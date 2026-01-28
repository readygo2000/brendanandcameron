/**
 * Client-side Whisker API service for native mobile apps.
 * Makes API calls directly from the device, bypassing server-side edge functions.
 * This works around Whisker's server IP blocking.
 */

import { supabase } from '@/integrations/supabase/client';

const WHISKER_API_BASE = 'https://v2.api.whisker.iothings.site';
const WHISKER_API_KEY = 'p7nd769px4';
const COGNITO_USER_POOL_ID = 'us-east-1_rjhNnZVAm';
const COGNITO_CLIENT_ID = '5dcfbfj2ur7q5c2dljv4j5rfgr';

interface WhiskerCredentials {
  access_token: string;
  id_token: string;
  refresh_token: string;
  expires_at: number;
}

interface LitterRobot {
  litterRobotId: string;
  litterRobotSerial: string;
  litterRobotNickname: string;
  unitStatus: string;
  cycleCount: number;
  litterLevel: number;
  isDFITriggered: boolean;
  nightLightActive: boolean;
  panelLockActive: boolean;
  sleepModeActive: boolean;
  cleanCycleWaitTimeMinutes: number;
}

/**
 * Get stored Whisker credentials from platform_connections
 */
async function getStoredCredentials(): Promise<WhiskerCredentials | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from('platform_connections')
    .select('credentials')
    .eq('platform', 'whisker')
    .eq('user_id', user.id)
    .single();

  if (!data?.credentials) return null;
  
  const creds = data.credentials as unknown as WhiskerCredentials;
  return creds;
}

/**
 * Refresh tokens using Cognito
 */
async function refreshTokens(refreshToken: string): Promise<WhiskerCredentials | null> {
  try {
    const response = await fetch(`https://cognito-idp.us-east-1.amazonaws.com/`, {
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
      console.error('Token refresh failed:', response.status);
      return null;
    }

    const result = await response.json();
    const authResult = result.AuthenticationResult;

    if (!authResult) {
      console.error('No auth result in refresh response');
      return null;
    }

    const newCredentials: WhiskerCredentials = {
      access_token: authResult.AccessToken,
      id_token: authResult.IdToken,
      refresh_token: refreshToken, // Refresh token stays the same
      expires_at: Date.now() + (authResult.ExpiresIn * 1000),
    };

    // Update stored credentials
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await supabase
        .from('platform_connections')
        .update({
          credentials: newCredentials as any,
          updated_at: new Date().toISOString(),
        })
        .eq('platform', 'whisker')
        .eq('user_id', user.id);
    }

    return newCredentials;
  } catch (error) {
    console.error('Token refresh error:', error);
    return null;
  }
}

/**
 * Get valid credentials, refreshing if needed
 */
async function getValidCredentials(): Promise<WhiskerCredentials | null> {
  let credentials = await getStoredCredentials();
  if (!credentials) return null;

  // Check if token is expired or expiring soon (within 5 minutes)
  const isExpired = credentials.expires_at < Date.now() + (5 * 60 * 1000);
  
  if (isExpired && credentials.refresh_token) {
    credentials = await refreshTokens(credentials.refresh_token);
  }

  return credentials;
}

/**
 * Make a request to the Whisker API
 */
async function whiskerRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ data?: T; error?: string }> {
  const credentials = await getValidCredentials();
  
  if (!credentials) {
    return { error: 'Not connected to Whisker. Please connect in Settings.' };
  }

  try {
    const response = await fetch(`${WHISKER_API_BASE}${endpoint}`, {
      ...options,
      headers: {
        'Authorization': `Bearer ${credentials.id_token}`,
        'x-api-key': WHISKER_API_KEY,
        'Content-Type': 'application/json',
        'User-Agent': 'Whisker/3.0.0 (iPhone; iOS 17.0; Scale/2.00)',
        ...options.headers,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Whisker API error:', response.status, errorText);
      return { error: `API error: ${response.status}` };
    }

    const data = await response.json();
    return { data };
  } catch (error) {
    console.error('Whisker request failed:', error);
    return { error: error instanceof Error ? error.message : 'Request failed' };
  }
}

/**
 * Fetch all LitterRobot devices
 */
export async function fetchLitterRobots(): Promise<{ devices?: LitterRobot[]; error?: string }> {
  const result = await whiskerRequest<LitterRobot[]>('/litter-robots');
  if (result.error) return { error: result.error };
  return { devices: result.data };
}

/**
 * Send a command to a LitterRobot
 */
export async function sendLitterRobotCommand(
  robotId: string,
  command: string,
  value?: string | number | boolean
): Promise<{ success: boolean; error?: string }> {
  const body: Record<string, unknown> = {};
  
  // Map commands to API format
  switch (command) {
    case 'cycle':
      body.cleanCycleCommand = 'START';
      break;
    case 'nightLight':
      body.nightLightActive = value;
      break;
    case 'panelLock':
      body.panelLockActive = value;
      break;
    case 'sleepMode':
      body.sleepModeActive = value;
      break;
    case 'waitTime':
      body.cleanCycleWaitTimeMinutes = value;
      break;
    default:
      return { success: false, error: `Unknown command: ${command}` };
  }

  const result = await whiskerRequest(`/litter-robots/${robotId}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });

  if (result.error) return { success: false, error: result.error };
  return { success: true };
}

/**
 * Check if we're running in a native Capacitor app
 */
export function isNativeApp(): boolean {
  return typeof (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor !== 'undefined' && 
         (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;
}
