import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface UserActivityLog {
  id: string;
  user_id: string;
  activity_type: string;
  metadata: Record<string, unknown>;
  created_at: string;
  profile?: {
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    avatar_url: string | null;
  };
}

export function useUserActivityLogs() {
  const [logs, setLogs] = useState<UserActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [profiles, setProfiles] = useState<Record<string, UserActivityLog['profile']>>({});

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      
      // Fetch activity logs (admin-only via RLS)
      // Use type assertion since table was just created
      const { data: logsData, error: logsError } = await (supabase
        .from('user_activity_logs' as 'device_action_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100)) as unknown as { data: Array<{id: string; user_id: string; activity_type: string; metadata: Record<string, unknown>; created_at: string}> | null; error: Error | null };

      if (logsError) throw logsError;

      if (logsData && logsData.length > 0) {
        // Get unique user IDs
        const userIds = [...new Set(logsData.map(log => log.user_id))];
        
        // Fetch profiles using the RPC function
        const { data: profilesData } = await supabase
          .rpc('get_public_profiles', { user_ids: userIds });

        const profilesMap: Record<string, UserActivityLog['profile']> = {};
        
        // Also fetch emails for admins (they have access via RLS)
        const { data: fullProfiles } = await supabase
          .from('profiles')
          .select('user_id, first_name, last_name, email, avatar_url')
          .in('user_id', userIds);

        if (fullProfiles) {
          fullProfiles.forEach(profile => {
            if (profile.user_id) {
              profilesMap[profile.user_id] = {
                first_name: profile.first_name,
                last_name: profile.last_name,
                email: profile.email,
                avatar_url: profile.avatar_url,
              };
            }
          });
        } else if (profilesData) {
          profilesData.forEach((profile: { user_id: string; first_name: string | null; last_name: string | null; avatar_url: string | null }) => {
            profilesMap[profile.user_id] = {
              first_name: profile.first_name,
              last_name: profile.last_name,
              email: null,
              avatar_url: profile.avatar_url,
            };
          });
        }

        setProfiles(profilesMap);
        
        // Map logs with profile data
        const logsWithProfiles = logsData.map(log => ({
          ...log,
          metadata: log.metadata as Record<string, unknown>,
          profile: profilesMap[log.user_id],
        }));

        setLogs(logsWithProfiles);
      } else {
        setLogs([]);
      }
    } catch (error) {
      console.error('Error fetching activity logs:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const logActivity = useCallback(async (activityType: string, metadata: Record<string, unknown> = {}) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return false;

      // Use raw fetch to insert since types aren't regenerated yet
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/user_activity_logs`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
          },
          body: JSON.stringify({
            user_id: user.id,
            activity_type: activityType,
            metadata,
          }),
        }
      );

      if (!response.ok) throw new Error('Failed to log activity');
      return true;
    } catch (error) {
      console.error('Error logging activity:', error);
      return false;
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return {
    logs,
    loading,
    logActivity,
    refreshLogs: fetchLogs,
    profiles,
  };
}
