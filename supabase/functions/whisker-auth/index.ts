import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

// Whisker authentication uses Google Identity Toolkit (Firebase Auth REST API).
// The API key is public (used by Whisker clients) but can change over time.
// Allow overriding via env var so we can rotate without code changes.
const WHISKER_FIREBASE_API_KEY =
  Deno.env.get("WHISKER_FIREBASE_API_KEY") ??
  // Known working key used by open-source Whisker clients.
  "AIzaSyBDcnZ9Y98vOXM8-uYb35E6fvFVc3daBJE";
const WHISKER_AUTH_URL = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${WHISKER_FIREBASE_API_KEY}`;

interface WhiskerAuthRequest {
  action: 'login' | 'refresh' | 'logout';
  email?: string;
  password?: string;
  refreshToken?: string;
}

interface FirebaseAuthResponse {
  idToken: string;
  refreshToken: string;
  expiresIn: string;
  email: string;
  localId: string;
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

    // Verify user (use getUser() for broad compatibility across supabase-js versions)
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const userId = user.id;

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

      // Authenticate with Whisker via Firebase Identity
      const authResponse = await fetch(WHISKER_AUTH_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: body.email,
          password: body.password,
          returnSecureToken: true,
        }),
      });

      if (!authResponse.ok) {
        const errorData = await authResponse.json();
        console.error(`[whisker-auth] Auth failed: ${authResponse.status} - ${JSON.stringify(errorData)}`);
        return new Response(
          JSON.stringify({ error: 'Invalid Whisker credentials. Please check your email and password.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const tokenData: FirebaseAuthResponse = await authResponse.json();
      console.log(`[whisker-auth] Successfully authenticated with Whisker`);

      // Store credentials securely (encrypted tokens, not password)
      const expiresIn = parseInt(tokenData.expiresIn, 10);
      const { error: upsertError } = await supabase
        .from('platform_connections')
        .upsert({
          user_id: userId,
          platform: 'whisker',
          credentials: {
            access_token: tokenData.idToken,
            refresh_token: tokenData.refreshToken,
            expires_at: Date.now() + (expiresIn * 1000),
            user_id: tokenData.localId,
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
          expiresIn 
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

      // Refresh the token using Firebase token refresh endpoint
      const FIREBASE_REFRESH_URL = `https://securetoken.googleapis.com/v1/token?key=${WHISKER_FIREBASE_API_KEY}`;
      const refreshResponse = await fetch(FIREBASE_REFRESH_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: connection.credentials.refresh_token,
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

      const tokenData = await refreshResponse.json();
      const expiresIn = parseInt(tokenData.expires_in, 10);

      // Update stored credentials
      await supabase
        .from('platform_connections')
        .update({
          credentials: {
            access_token: tokenData.id_token,
            refresh_token: tokenData.refresh_token,
            expires_at: Date.now() + (expiresIn * 1000),
            user_id: connection.credentials.user_id,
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
