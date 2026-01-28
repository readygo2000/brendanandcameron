import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.93.2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const WHISKER_API_BASE = "https://v2.api.whisker.iothings.site";
// Whisker v2 API requires an x-api-key header in addition to Cognito tokens.
// This value is used by community integrations (e.g., pylitterbot) and appears to be non-secret.
const WHISKER_API_KEY = "p7nd769px4";

// Whisker API v2 device response format
interface WhiskerDevice {
  litterRobotId: string;
  serial: string;
  name: string;
  unitStatus: string;
  litterLevel?: number;
  cycleCount?: number;
  nightLightActive?: boolean;
  panelLockActive?: boolean;
  sleepModeActive?: boolean;
  isDFITriggered?: boolean;
  cleanCycleWaitTimeMinutes?: number;
  // Additional v2 fields
  litterRobotNickname?: string;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Validate authorization
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } }
    });

    // Verify session via signing-keys compatible claims check
    const jwt = authHeader.replace('Bearer ', '');
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(jwt);
    if (claimsError || !claimsData?.claims?.sub) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const userId = claimsData.claims.sub;

    // Get Whisker access token (now uses Cognito tokens)
    const { data: connection, error: fetchError } = await supabase
      .from('platform_connections')
      .select('credentials')
      .eq('user_id', userId)
      .eq('platform', 'whisker')
      .single();

    // Whisker v2 expects the Cognito id_token for most device endpoints.
    const idToken = connection?.credentials?.id_token;
    
    if (fetchError || !idToken) {
      return new Response(
        JSON.stringify({ error: 'Whisker not connected. Please connect in Settings.' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // accessToken is already defined above from the Cognito tokens
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'list';

    console.log(`[whisker-devices] Action: ${action} for user: ${userId}`);

    if (action === 'list') {
      // Fetch robots from Whisker API v2 (uses /litter-robots endpoint)
      console.log(`[whisker-devices] Fetching robots from ${WHISKER_API_BASE}/litter-robots`);
      const robotsResponse = await fetch(`${WHISKER_API_BASE}/litter-robots`, {
        headers: {
          'Authorization': `Bearer ${idToken}`,
          'x-api-key': WHISKER_API_KEY,
          'Content-Type': 'application/json',
        },
      });

      if (!robotsResponse.ok) {
        const errorText = await robotsResponse.text();
        console.error(`[whisker-devices] Failed to fetch robots: ${robotsResponse.status} - ${errorText}`);
        
        if (robotsResponse.status === 401) {
          // Token expired, try to refresh
          return new Response(
            JSON.stringify({ error: 'Session expired. Please reconnect Whisker.' }),
            { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        
        return new Response(
          JSON.stringify({
            error: 'Failed to fetch devices from Whisker',
            details: errorText,
            status: robotsResponse.status,
          }),
          { status: robotsResponse.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const robots: WhiskerDevice[] = await robotsResponse.json();
      console.log(`[whisker-devices] Found ${robots.length} robots`);

      // Cache devices in our database
      for (const robot of robots) {
        const robotName = robot.litterRobotNickname || robot.name || `LitterRobot ${robot.serial}`;
        await supabase
          .from('devices')
          .upsert({
            user_id: userId,
            platform: 'whisker',
            external_id: robot.litterRobotId,
            name: robotName,
            room: 'Pet Care',
            category: 'pet',
            status: 'online',
            state: {
              unitStatus: robot.unitStatus || 'unknown',
              litterLevel: robot.litterLevel ?? 0,
              cycleCount: robot.cycleCount ?? 0,
              nightLightActive: robot.nightLightActive ?? false,
              panelLockActive: robot.panelLockActive ?? false,
              sleepModeActive: robot.sleepModeActive ?? false,
              drawerFull: robot.isDFITriggered ?? false,
              waitTime: robot.cleanCycleWaitTimeMinutes ?? 7,
              serial: robot.serial,
            },
            last_updated: new Date().toISOString(),
          }, {
            onConflict: 'user_id,platform,external_id',
          });
      }

      // Update last sync
      await supabase
        .from('platform_connections')
        .update({ last_sync: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('platform', 'whisker');

      return new Response(
        JSON.stringify({ 
          success: true, 
          devices: robots.map(r => ({
            id: r.litterRobotId,
            name: r.litterRobotNickname || r.name || `LitterRobot ${r.serial}`,
            serial: r.serial,
            unitStatus: r.unitStatus || 'unknown',
            litterLevel: r.litterLevel ?? 0,
            cycleCount: r.cycleCount ?? 0,
            nightLightActive: r.nightLightActive ?? false,
            panelLockActive: r.panelLockActive ?? false,
            sleepModeActive: r.sleepModeActive ?? false,
            drawerFull: r.isDFITriggered ?? false,
            waitTime: r.cleanCycleWaitTimeMinutes ?? 7,
          }))
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );

    } else if (action === 'command') {
      const { deviceId, command } = body;
      
      if (!deviceId || !command) {
        return new Response(
          JSON.stringify({ error: 'deviceId and command are required' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Map commands to Whisker API endpoints
      let endpoint = '';
      let method = 'POST';
      let commandBody: Record<string, unknown> = {};

      switch (command) {
        case 'cycle':
          endpoint = `/litter-robots/${deviceId}/cycle`;
          break;
        case 'nightLight':
          endpoint = `/litter-robots/${deviceId}`;
          method = 'PATCH';
          commandBody = { nightLightActive: body.value ?? true };
          break;
        case 'panelLock':
          endpoint = `/litter-robots/${deviceId}`;
          method = 'PATCH';
          commandBody = { panelLockActive: body.value ?? true };
          break;
        case 'sleepMode':
          endpoint = `/litter-robots/${deviceId}`;
          method = 'PATCH';
          commandBody = { sleepModeActive: body.value ?? true };
          break;
        default:
          return new Response(
            JSON.stringify({ error: `Unknown command: ${command}` }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
      }

      console.log(`[whisker-devices] Sending command: ${command} to device: ${deviceId}`);

      const commandResponse = await fetch(`${WHISKER_API_BASE}${endpoint}`, {
        method,
        headers: {
          'Authorization': `Bearer ${idToken}`,
          'x-api-key': WHISKER_API_KEY,
          'Content-Type': 'application/json',
        },
        body: method !== 'GET' ? JSON.stringify(commandBody) : undefined,
      });

      if (!commandResponse.ok) {
        const errorText = await commandResponse.text();
        console.error(`[whisker-devices] Command failed: ${commandResponse.status} - ${errorText}`);
        return new Response(
          JSON.stringify({
            error: 'Failed to execute command',
            details: errorText,
            status: commandResponse.status,
          }),
          { status: commandResponse.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({ success: true, message: `Command ${command} executed` }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ error: 'Invalid action' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[whisker-devices] Error:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
