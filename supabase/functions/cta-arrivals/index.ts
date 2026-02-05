import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

interface BusPrediction {
  tmstmp: string;
  typ: string;
  stpid: string;
  stpnm: string;
  vid: string;
  dstp: number;
  rt: string;
  rtdd: string;
  rtdir: string;
  des: string;
  prdtm: string;
  prdctdn: string;
  dly: boolean;
}

interface TrainEta {
  staId: string;
  stpId: string;
  staNm: string;
  stpDe: string;
  rn: string;
  rt: string;
  destSt: string;
  destNm: string;
  trDr: string;
  prdt: string;
  arrT: string;
  isApp: string;
  isSch: string;
  isDly: string;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Verify authentication
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      console.error('No authorization header provided');
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace('Bearer ', '');
    const { data, error: claimsError } = await supabaseClient.auth.getClaims(token);
    if (claimsError || !data?.claims) {
      console.error('User authentication failed:', claimsError);
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const url = new URL(req.url);
    const transitType = url.searchParams.get('type'); // 'bus' or 'rail'
    const stopId = url.searchParams.get('stopId');
    const routeId = url.searchParams.get('routeId');
    const direction = url.searchParams.get('direction');

    if (!transitType || !stopId) {
      return new Response(
        JSON.stringify({ error: 'Missing required parameters: type and stopId' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Fetching ${transitType} arrivals for stop ${stopId}, route ${routeId}, direction ${direction}`);

    let arrivals: Array<{
      arrivalTime: string;
      minutesAway: number | string;
      destination: string;
      route: string;
      routeDirection: string;
      isDelayed: boolean;
      isApproaching: boolean;
      vehicleId: string;
    }> = [];

    if (transitType === 'bus') {
      const busApiKey = Deno.env.get('CTA_BUS_API_KEY');
      if (!busApiKey) {
        console.error('CTA_BUS_API_KEY not configured');
        return new Response(
          JSON.stringify({ error: 'Bus API key not configured' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Build URL with optional route filter
      let apiUrl = `https://www.ctabustracker.com/bustime/api/v3/getpredictions?key=${busApiKey}&stpid=${stopId}&format=json&top=5`;
      if (routeId) {
        apiUrl += `&rt=${routeId}`;
      }

      console.log('Calling Bus API:', apiUrl.replace(busApiKey, 'REDACTED'));
      
      const response = await fetch(apiUrl);
      const data = await response.json();

      console.log('Bus API response:', JSON.stringify(data).substring(0, 500));

      if (data['bustime-response']?.error) {
        console.error('Bus API error:', data['bustime-response'].error);
        // Return empty arrivals instead of error - might just be no predictions available
        arrivals = [];
      } else if (data['bustime-response']?.prd) {
        const predictions: BusPrediction[] = data['bustime-response'].prd;
        
        // Filter by direction if specified
        const filtered = direction 
          ? predictions.filter(p => p.rtdir.toLowerCase().includes(direction.toLowerCase()))
          : predictions;

        arrivals = filtered.slice(0, 3).map(p => ({
          arrivalTime: p.prdtm,
          minutesAway: p.prdctdn === 'DUE' ? 'Due' : parseInt(p.prdctdn),
          destination: p.des,
          route: p.rt,
          routeDirection: p.rtdir,
          isDelayed: p.dly,
          isApproaching: p.prdctdn === 'DUE' || parseInt(p.prdctdn) <= 1,
          vehicleId: p.vid,
        }));
      }

    } else if (transitType === 'rail') {
      const trainApiKey = Deno.env.get('CTA_TRAIN_API_KEY');
      if (!trainApiKey) {
        console.error('CTA_TRAIN_API_KEY not configured');
        return new Response(
          JSON.stringify({ error: 'Train API key not configured' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // For trains, stopId can be either mapid (station) or stpid (platform)
      // We'll use stpid for platform-specific arrivals
      let apiUrl = `https://lapi.transitchicago.com/api/1.0/ttarrivals.aspx?key=${trainApiKey}&stpid=${stopId}&outputType=JSON&max=5`;
      if (routeId) {
        apiUrl += `&rt=${routeId}`;
      }

      console.log('Calling Train API:', apiUrl.replace(trainApiKey, 'REDACTED'));

      const response = await fetch(apiUrl);
      const data = await response.json();

      console.log('Train API response:', JSON.stringify(data).substring(0, 500));

      if (data.ctatt?.errCd !== '0' && data.ctatt?.errCd !== 0) {
        console.error('Train API error:', data.ctatt?.errNm);
        arrivals = [];
      } else if (data.ctatt?.eta) {
        const etas: TrainEta[] = Array.isArray(data.ctatt.eta) ? data.ctatt.eta : [data.ctatt.eta];
        
        arrivals = etas.slice(0, 3).map(eta => {
          // CTA API returns prdt (prediction time) and arrT (arrival time) in Chicago local time
          // Format: yyyy-MM-ddTHH:mm:ss
          // We use prdt as the "now" reference since that's when CTA made the prediction
          const prdtTime = eta.prdt; // prediction timestamp from CTA
          const arrTime = eta.arrT;  // arrival timestamp from CTA
          
          // Parse both timestamps (same format: yyyy-MM-ddTHH:mm:ss)
          const parseCtaTime = (timeStr: string) => {
            const year = parseInt(timeStr.substring(0, 4));
            const month = parseInt(timeStr.substring(5, 7)) - 1;
            const day = parseInt(timeStr.substring(8, 10));
            const hour = parseInt(timeStr.substring(11, 13));
            const minute = parseInt(timeStr.substring(14, 16));
            const second = parseInt(timeStr.substring(17, 19));
            return new Date(year, month, day, hour, minute, second);
          };
          
          const predictionDate = parseCtaTime(prdtTime);
          const arrivalDate = parseCtaTime(arrTime);
          
          // Calculate difference between arrival and prediction time
          const diffMs = arrivalDate.getTime() - predictionDate.getTime();
          const diffMins = Math.round(diffMs / 60000);

          console.log(`Train ${eta.rn}: prdt=${prdtTime}, arrT=${arrTime}, isApp=${eta.isApp}, calculated mins=${diffMins}`);

          return {
            arrivalTime: eta.arrT,
            minutesAway: eta.isApp === '1' ? 'Due' : Math.max(0, diffMins),
            destination: eta.destNm,
            route: eta.rt,
            routeDirection: eta.stpDe,
            isDelayed: eta.isDly === '1',
            isApproaching: eta.isApp === '1',
            vehicleId: eta.rn,
          };
        });
      }
    } else {
      return new Response(
        JSON.stringify({ error: 'Invalid transit type. Use "bus" or "rail"' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Returning ${arrivals.length} arrivals`);

    return new Response(
      JSON.stringify({ arrivals, timestamp: new Date().toISOString() }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in cta-arrivals function:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: 'Internal server error', details: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
