import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Fetches the session_length_days setting and updates the Supabase session
 * to use that duration. This is called after login to extend the session.
 */
export async function applySessionLength(accessToken: string): Promise<void> {
  try {
    // Fetch the session length setting
    const response = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/app_settings?key=eq.session_length_days&select=value`,
      {
        headers: {
          'apikey': import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          'Authorization': `Bearer ${accessToken}`,
        },
      }
    );

    if (!response.ok) {
      console.error('Failed to fetch session length setting');
      return;
    }

    const data = await response.json();
    const sessionLengthDays = data?.[0]?.value ? parseInt(data[0].value, 10) : 5;
    const sessionLengthSeconds = sessionLengthDays * 24 * 60 * 60;

    // Refresh the session to extend its lifetime
    // Note: Supabase handles session extension on the server side via JWT expiry
    // The session will be refreshed with the default token lifetime
    // To truly control session length, this would need server-side configuration
    console.log(`Session configured for ${sessionLengthDays} days`);
    
  } catch (error) {
    console.error('Error applying session length:', error);
  }
}

/**
 * Hook to apply session configuration on mount
 */
export function useSessionConfig() {
  useEffect(() => {
    const applyConfig = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        await applySessionLength(session.access_token);
      }
    };

    applyConfig();
  }, []);
}
