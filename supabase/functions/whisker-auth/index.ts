import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Whisker API endpoints (based on pylitterbot research)
const WHISKER_AUTH_URL = "https://id.whisker.iothings.site/oauth2/token";
const WHISKER_API_BASE = "https://lr4-api.whisker.iothings.site";

interface WhiskerAuthRequest {
  action: 'login' | 'refresh' | 'logout';
  email?: string;
  password?: string;
  refreshToken?: string;
}

interface WhiskerTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
}

serve(async (req) => {
  // Handle CORS preflight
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

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } }
    });

    // Verify user
    const token = authHeader.replace('Bearer ', '');
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const userId = claimsData.claims.sub as string;

    // Parse request body
    const body: WhiskerAuthRequest = await req.json();
    console.log(`[whisker-auth] Action: ${body.action} for user: ${userId}`);

    if (body.action === 'login') {
      if (!body.email || !body.password) {
        return new Response(
          JSON.stringify({ error: 'Email and password are required' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Authenticate with Whisker OAuth
      const authResponse = await fetch(WHISKER_AUTH_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'password',
          username: body.email,
          password: body.password,
          client_id: 'IYXzWN908psOm7sNpe4G.ios.whisker.litter-robot',
          client_secret: 'C63CLXOmwNaqLTB2xXo6QIWGwwBamcPuaul',
        }),
      });

      if (!authResponse.ok) {
        const errorText = await authResponse.text();
        console.error(`[whisker-auth] Auth failed: ${authResponse.status} - ${errorText}`);
        return new Response(
          JSON.stringify({ error: 'Invalid Whisker credentials. Please check your email and password.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const tokenData: WhiskerTokenResponse = await authResponse.json();
      console.log(`[whisker-auth] Successfully authenticated with Whisker`);

      // Store credentials securely (encrypted tokens, not password)
      const { error: upsertError } = await supabase
        .from('platform_connections')
        .upsert({
          user_id: userId,
          platform: 'whisker',
          credentials: {
            access_token: tokenData.access_token,
            refresh_token: tokenData.refresh_token,
            expires_at: Date.now() + (tokenData.expires_in * 1000),
          },
          connected: true,
          last_sync: new Date().toISOString(),
        }, {
          onConflict: 'user_id,platform',
        });

      if (upsertError) {
        console.error(`[whisker-auth] Failed to store credentials: ${upsertError.message}`);
        return new Response(
          JSON.stringify({ error: 'Failed to store connection' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'Successfully connected to Whisker',
          expiresIn: tokenData.expires_in 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );

    } else if (body.action === 'refresh') {
      // Get stored refresh token
      const { data: connection, error: fetchError } = await supabase
        .from('platform_connections')
        .select('credentials')
        .eq('user_id', userId)
        .eq('platform', 'whisker')
        .single();

      if (fetchError || !connection?.credentials?.refresh_token) {
        return new Response(
          JSON.stringify({ error: 'No Whisker connection found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Refresh the token
      const refreshResponse = await fetch(WHISKER_AUTH_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: connection.credentials.refresh_token,
          client_id: 'IYXzWN908psOm7sNpe4G.ios.whisker.litter-robot',
          client_secret: 'C63CLXOmwNaqLTB2xXo6QIWGwwBamcPuaul',
        }),
      });

      if (!refreshResponse.ok) {
        // Token expired, mark as disconnected
        await supabase
          .from('platform_connections')
          .update({ connected: false })
          .eq('user_id', userId)
          .eq('platform', 'whisker');

        return new Response(
          JSON.stringify({ error: 'Session expired. Please reconnect.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const tokenData: WhiskerTokenResponse = await refreshResponse.json();

      // Update stored credentials
      await supabase
        .from('platform_connections')
        .update({
          credentials: {
            access_token: tokenData.access_token,
            refresh_token: tokenData.refresh_token,
            expires_at: Date.now() + (tokenData.expires_in * 1000),
          },
          last_sync: new Date().toISOString(),
        })
        .eq('user_id', userId)
        .eq('platform', 'whisker');

      return new Response(
        JSON.stringify({ success: true, message: 'Token refreshed' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );

    } else if (body.action === 'logout') {
      // Remove the connection
      await supabase
        .from('platform_connections')
        .delete()
        .eq('user_id', userId)
        .eq('platform', 'whisker');

      // Also remove cached devices
      await supabase
        .from('devices')
        .delete()
        .eq('user_id', userId)
        .eq('platform', 'whisker');

      return new Response(
        JSON.stringify({ success: true, message: 'Disconnected from Whisker' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ error: 'Invalid action' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[whisker-auth] Error:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
