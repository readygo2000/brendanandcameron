import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

// Whisker authentication uses a two-step process:
// 1. Login to Whisker AWS Lambda endpoint to get a custom token
// 2. Exchange the custom token for Firebase credentials
const WHISKER_LOGIN_URL = "https://42nk7qrhdg.execute-api.us-east-1.amazonaws.com/prod/login";

// Whisker’s AWS API Gateway endpoint can return 403 if requests don’t look like the official app.
// We mimic a generic mobile User-Agent to improve compatibility.
const WHISKER_USER_AGENT =
  Deno.env.get("WHISKER_USER_AGENT") ??
  "Whisker/3.0.0 (iPhone; iOS 17.0; Scale/2.00)";

// Firebase API key for Whisker - can be overridden via env var
const WHISKER_FIREBASE_API_KEY =
  Deno.env.get("WHISKER_FIREBASE_API_KEY") ??
  "AIzaSyCxrfSN4pMN_xM8-uYb35E6fvFVc3daBJE";

const FIREBASE_VERIFY_CUSTOM_TOKEN_URL = `https://www.googleapis.com/identitytoolkit/v3/relyingparty/verifyCustomToken?key=${WHISKER_FIREBASE_API_KEY}`;
const FIREBASE_VERIFY_PASSWORD_URL = `https://www.googleapis.com/identitytoolkit/v3/relyingparty/verifyPassword?key=${WHISKER_FIREBASE_API_KEY}`;
const FIREBASE_REFRESH_TOKEN_URL = `https://securetoken.googleapis.com/v1/token?key=${WHISKER_FIREBASE_API_KEY}`;

interface WhiskerAuthRequest {
  action: 'login' | 'refresh' | 'logout';
  email?: string;
  password?: string;
  refreshToken?: string;
}

interface WhiskerLoginResponse {
  token: string;
  userId?: string;
}

interface FirebaseTokenResponse {
  idToken: string;
  refreshToken: string;
  expiresIn: string;
}

interface FirebasePasswordResponse {
  idToken: string;
  refreshToken: string;
  expiresIn: string;
  localId?: string;
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Validate authorization
    const authHeader = req.headers.get('Authorization');
    console.log(`[whisker-auth] Authorization header present: ${!!authHeader}, starts with Bearer: ${authHeader?.startsWith('Bearer ')}`);
    
    if (!authHeader?.startsWith('Bearer ')) {
      console.error('[whisker-auth] Missing or invalid Authorization header');
      return new Response(
        JSON.stringify({ error: 'Unauthorized - missing or invalid Authorization header' }),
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
    // NOTE: In edge-runtime, relying on global Authorization headers can be inconsistent across SDK versions.
    // Passing the JWT explicitly is the most reliable approach.
    const jwt = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(jwt);
    if (userError || !user) {
      console.error('[whisker-auth] supabase.auth.getUser() failed', {
        message: userError?.message,
        name: (userError as any)?.name,
        status: (userError as any)?.status,
      });
      return new Response(
        JSON.stringify({ error: 'Unauthorized - invalid session' }),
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

      // Step 1: Login to Whisker to get custom token
      console.log(`[whisker-auth] Step 1: Authenticating with Whisker Lambda endpoint`);
      const whiskerResponse = await fetch(WHISKER_LOGIN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'User-Agent': WHISKER_USER_AGENT,
          'Accept-Language': 'en-US,en;q=0.9',
        },
        body: JSON.stringify({
          email: body.email,
          password: body.password,
        }),
      });

      let tokenData: FirebaseTokenResponse | FirebasePasswordResponse | null = null;
      let whiskerUserId: string | undefined = undefined;

      if (whiskerResponse.ok) {
        const whiskerData: WhiskerLoginResponse = await whiskerResponse.json();
        whiskerUserId = whiskerData.userId;
        console.log(`[whisker-auth] Step 1 complete: Got custom token from Whisker`);

        // Step 2: Exchange custom token for Firebase credentials
        console.log(`[whisker-auth] Step 2: Exchanging custom token for Firebase credentials`);
        const firebaseResponse = await fetch(FIREBASE_VERIFY_CUSTOM_TOKEN_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'User-Agent': WHISKER_USER_AGENT,
          },
          body: JSON.stringify({
            token: whiskerData.token,
            returnSecureToken: true,
          }),
        });

        if (!firebaseResponse.ok) {
          const errorText = await firebaseResponse.text();
          console.error(`[whisker-auth] Firebase token exchange failed: ${firebaseResponse.status} - ${errorText}`);
          return new Response(
            JSON.stringify({ error: 'Failed to authenticate with Whisker service. Please try again.', upstream: { status: firebaseResponse.status, body: errorText } }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        tokenData = await firebaseResponse.json();
        console.log(`[whisker-auth] Step 2 complete: Got Firebase credentials (custom token exchange)`);
      } else {
        const status = whiskerResponse.status;
        const errorText = await whiskerResponse.text();
        console.error(`[whisker-auth] Whisker login failed: ${status} - ${errorText}`);

        // If Whisker’s AWS endpoint blocks server requests (403), try direct Firebase email/password.
        if (status === 403) {
          console.log(`[whisker-auth] Step 1 fallback: 403 from Whisker login; trying Firebase verifyPassword`);
          const firebasePasswordResponse = await fetch(FIREBASE_VERIFY_PASSWORD_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json',
              'User-Agent': WHISKER_USER_AGENT,
            },
            body: JSON.stringify({
              email: body.email,
              password: body.password,
              returnSecureToken: true,
            }),
          });

          if (!firebasePasswordResponse.ok) {
            const fpText = await firebasePasswordResponse.text();
            console.error(`[whisker-auth] Firebase verifyPassword failed: ${firebasePasswordResponse.status} - ${fpText}`);
            return new Response(
              JSON.stringify({ error: 'Whisker login failed (403) and Firebase password login also failed. Please verify credentials and try again.', upstream: { whisker: { status, body: errorText }, firebase: { status: firebasePasswordResponse.status, body: fpText } } }),
              { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }

          tokenData = await firebasePasswordResponse.json();
          whiskerUserId = (tokenData as FirebasePasswordResponse).localId;
          console.log(`[whisker-auth] Step 1 fallback complete: Got Firebase credentials (verifyPassword)`);
        } else {
          let message = 'Whisker login failed.';
          if (status === 401) message = 'Invalid Whisker credentials. Please check your email and password.';
          if (status === 403) message = 'Whisker rejected this login attempt (403 Forbidden).';
          return new Response(
            JSON.stringify({ error: message, upstream: { status, body: errorText } }),
            { status: status || 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }

      if (!tokenData?.idToken || !tokenData?.refreshToken || !tokenData?.expiresIn) {
        console.error('[whisker-auth] Missing Firebase token fields in response');
        return new Response(
          JSON.stringify({ error: 'Unexpected authentication response from Whisker.' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Store credentials securely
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
            whisker_user_id: whiskerUserId,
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

      console.log(`[whisker-auth] Successfully connected to Whisker`);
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
      const refreshResponse = await fetch(FIREBASE_REFRESH_TOKEN_URL, {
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
            whisker_user_id: connection.credentials.whisker_user_id,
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
