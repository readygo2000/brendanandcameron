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

    // Get Whisker credentials
    const { data: connection, error: fetchError } = await supabase
      .from('platform_connections')
      .select('credentials')
      .eq('user_id', userId)
      .eq('platform', 'whisker')
      .single();

    if (fetchError || !connection?.credentials) {
      return new Response(
        JSON.stringify({ error: 'Whisker not connected. Please connect in Settings.' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let idToken = connection.credentials.id_token;
    let accessToken = connection.credentials.access_token;
    const refreshToken = connection.credentials.refresh_token;
    const expiresAt = connection.credentials.expires_at;

    console.log(`[whisker-devices] Token expires_at: ${expiresAt}, now: ${Date.now()}, expired: ${expiresAt && Date.now() > expiresAt}`);

    // Check if token is expired and refresh if needed
    if (expiresAt && Date.now() > expiresAt) {
      console.log(`[whisker-devices] Token expired, attempting refresh`);
      
      if (!refreshToken) {
        return new Response(
          JSON.stringify({ error: 'Whisker session expired. Please reconnect in Settings.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Refresh the token using Cognito
      const COGNITO_REGION = "us-east-1";
      const COGNITO_CLIENT_ID = "4552ujeu3aic90nf8qn53levmn";
      const COGNITO_IDP_URL = `https://cognito-idp.${COGNITO_REGION}.amazonaws.com`;

      try {
        const refreshResponse = await fetch(COGNITO_IDP_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-amz-json-1.1',
            'X-Amz-Target': 'AWSCognitoIdentityProviderService.InitiateAuth',
          },
          body: JSON.stringify({
            AuthFlow: 'REFRESH_TOKEN_AUTH',
            ClientId: COGNITO_CLIENT_ID,
            AuthParameters: {
              REFRESH_TOKEN: refreshToken,
            },
          }),
        });

        if (!refreshResponse.ok) {
          const errorText = await refreshResponse.text();
          console.error(`[whisker-devices] Token refresh failed: ${refreshResponse.status} - ${errorText}`);
          return new Response(
            JSON.stringify({ error: 'Whisker session expired. Please reconnect in Settings.' }),
            { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const refreshResult = await refreshResponse.json();
        const { AccessToken, IdToken, ExpiresIn } = refreshResult.AuthenticationResult;

        // Update stored credentials
        await supabase
          .from('platform_connections')
          .update({
            credentials: {
              access_token: AccessToken,
              id_token: IdToken,
              refresh_token: refreshToken, // Refresh token stays the same
              expires_at: Date.now() + (ExpiresIn * 1000),
              whisker_user_id: connection.credentials.whisker_user_id,
            },
          })
          .eq('user_id', userId)
          .eq('platform', 'whisker');

        idToken = IdToken;
        accessToken = AccessToken;
        console.log(`[whisker-devices] Token refreshed successfully`);
      } catch (e) {
        console.error(`[whisker-devices] Token refresh error:`, e);
        return new Response(
          JSON.stringify({ error: 'Failed to refresh Whisker session. Please reconnect in Settings.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    if (!idToken || !accessToken) {
      return new Response(
        JSON.stringify({ error: 'Whisker not connected. Please connect in Settings.' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action || 'list';

    console.log(`[whisker-devices] Action: ${action} for user: ${userId}`);

    if (action === 'list') {
      // Fetch robots from Whisker API v2 (uses /litter-robots endpoint)
      const url = `${WHISKER_API_BASE}/litter-robots`;
      console.log(`[whisker-devices] Fetching robots from ${url}`);
      console.log(`[whisker-devices] Using idToken (first 80 chars): ${idToken.substring(0, 80)}`);
      
      // Construct headers explicitly
      const headers = new Headers();
      headers.set('Authorization', `Bearer ${idToken}`);
      headers.set('x-api-key', WHISKER_API_KEY);
      headers.set('User-Agent', 'Whisker/3.0.0 (iPhone; iOS 17.0; Scale/2.00)');
      headers.set('Accept', 'application/json');
      headers.set('Accept-Language', 'en-US,en;q=0.9');
      headers.set('Accept-Encoding', 'gzip, deflate, br');
      
      // Log the full Authorization header value for debugging
      console.log(`[whisker-devices] Full Authorization header: Authorization: Bearer ${idToken}`);
      
      const robotsResponse = await fetch(url, {
        method: 'GET',
        headers: headers,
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
          'User-Agent': 'Whisker/3.0.0',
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
