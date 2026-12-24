import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.93.2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

// Whisker uses Amazon Cognito for authentication (discovered from pylitterbot)
// These are base64-decoded values from the official integration
const COGNITO_USER_POOL_ID = "us-east-1_rjhNnZVAm";
const COGNITO_CLIENT_ID = "4552ujeu3aic90nf8qn53levmn";
const COGNITO_REGION = "us-east-1";

// Cognito endpoints
const COGNITO_IDP_URL = `https://cognito-idp.${COGNITO_REGION}.amazonaws.com`;

interface WhiskerAuthRequest {
  action: 'login' | 'refresh' | 'logout';
  email?: string;
  password?: string;
  refreshToken?: string;
}

interface CognitoAuthResult {
  AuthenticationResult: {
    AccessToken: string;
    IdToken: string;
    RefreshToken: string;
    ExpiresIn: number;
    TokenType: string;
  };
}

interface CognitoRefreshResult {
  AuthenticationResult: {
    AccessToken: string;
    IdToken: string;
    ExpiresIn: number;
    TokenType: string;
  };
}

// Generate SRP auth parameters for Cognito USER_PASSWORD_AUTH flow
async function authenticateWithCognito(email: string, password: string): Promise<CognitoAuthResult> {
  console.log(`[whisker-auth] Authenticating with Cognito USER_PASSWORD_AUTH`);
  
  const response = await fetch(COGNITO_IDP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': 'AWSCognitoIdentityProviderService.InitiateAuth',
    },
    body: JSON.stringify({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: COGNITO_CLIENT_ID,
      AuthParameters: {
        USERNAME: email,
        PASSWORD: password,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`[whisker-auth] Cognito auth failed: ${response.status} - ${errorText}`);
    
    // Parse Cognito error for user-friendly message
    try {
      const errorJson = JSON.parse(errorText);
      const errorType = errorJson.__type || '';
      
      if (errorType.includes('NotAuthorizedException')) {
        throw new Error('Invalid email or password. Please check your Whisker credentials.');
      } else if (errorType.includes('UserNotFoundException')) {
        throw new Error('No Whisker account found with this email address.');
      } else if (errorType.includes('UserNotConfirmedException')) {
        throw new Error('Your Whisker account email is not confirmed. Please check your email.');
      } else {
        throw new Error(errorJson.message || 'Authentication failed. Please try again.');
      }
    } catch (e) {
      if (e instanceof Error && e.message.includes('Whisker')) {
        throw e;
      }
      throw new Error('Failed to authenticate with Whisker. Please try again.');
    }
  }

  return await response.json();
}

async function refreshCognitoToken(refreshToken: string): Promise<CognitoRefreshResult> {
  console.log(`[whisker-auth] Refreshing Cognito token`);
  
  const response = await fetch(COGNITO_IDP_URL, {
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

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`[whisker-auth] Cognito refresh failed: ${response.status} - ${errorText}`);
    throw new Error('Session expired. Please reconnect to Whisker.');
  }

  return await response.json();
}

// Extract user ID from Cognito ID token (JWT)
function extractUserIdFromToken(idToken: string): string | null {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return null;
    
    const payload = JSON.parse(atob(parts[1]));
    return payload.sub || payload['cognito:username'] || null;
  } catch (e) {
    console.error('[whisker-auth] Failed to parse ID token:', e);
    return null;
  }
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

    // Verify session via signing-keys compatible claims check
    const jwt = authHeader.replace('Bearer ', '');
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(jwt);
    if (claimsError || !claimsData?.claims?.sub) {
      console.error('[whisker-auth] supabase.auth.getClaims() failed', {
        message: claimsError?.message,
        name: (claimsError as any)?.name,
        status: (claimsError as any)?.status,
      });
      return new Response(
        JSON.stringify({ error: 'Unauthorized - invalid session' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const userId = claimsData.claims.sub;
    console.log(`[whisker-auth] Authenticated user: ${userId}`);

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

      // Authenticate with Cognito
      console.log(`[whisker-auth] Step 1: Authenticating with Amazon Cognito`);
      const authResult = await authenticateWithCognito(body.email, body.password);
      console.log(`[whisker-auth] Step 1 complete: Got Cognito tokens`);

      const { AccessToken, IdToken, RefreshToken, ExpiresIn } = authResult.AuthenticationResult;
      const whiskerUserId = extractUserIdFromToken(IdToken);
      console.log(`[whisker-auth] Whisker user ID: ${whiskerUserId}`);

      // Store credentials securely
      const { error: upsertError } = await supabase
        .from('platform_connections')
        .upsert({
          user_id: userId,
          platform: 'whisker',
          credentials: {
            access_token: AccessToken,
            id_token: IdToken,
            refresh_token: RefreshToken,
            expires_at: Date.now() + (ExpiresIn * 1000),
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
          expiresIn: ExpiresIn 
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

      try {
        const refreshResult = await refreshCognitoToken(connection.credentials.refresh_token);
        const { AccessToken, IdToken, ExpiresIn } = refreshResult.AuthenticationResult;

        // Update stored credentials (refresh token stays the same with Cognito)
        await supabase
          .from('platform_connections')
          .update({
            credentials: {
              access_token: AccessToken,
              id_token: IdToken,
              refresh_token: connection.credentials.refresh_token,
              expires_at: Date.now() + (ExpiresIn * 1000),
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
      } catch (e) {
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
