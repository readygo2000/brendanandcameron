import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export interface DeviceActionLog {
  id: string;
  user_id: string;
  device_id: string;
  action_type: string;
  created_at: string;
  device?: {
    id: string;
    name: string;
    device_type: string | null;
    room: string | null;
  };
}

export function useDeviceActionLogs() {
  const [recentActions, setRecentActions] = useState<DeviceActionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchRecentActions = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Get the last 5 unique device actions by this user
      const { data, error } = await supabase
        .from('device_action_logs')
        .select(`
          id,
          user_id,
          device_id,
          action_type,
          created_at,
          devices (
            id,
            name,
            device_type,
            room
          )
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) throw error;

      // Filter to get last 5 unique device actions
      const uniqueActions: DeviceActionLog[] = [];
      const seenDeviceActions = new Set<string>();
      
      for (const log of data || []) {
        const key = `${log.device_id}-${log.action_type}`;
        if (!seenDeviceActions.has(key) && uniqueActions.length < 5) {
          seenDeviceActions.add(key);
          uniqueActions.push({
            ...log,
            device: log.devices as DeviceActionLog['device']
          });
        }
      }

      setRecentActions(uniqueActions);
    } catch (error) {
      console.error('Error fetching recent actions:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const logAction = useCallback(async (deviceId: string, actionType: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast({
          title: "Error",
          description: "You must be logged in to perform actions",
          variant: "destructive",
        });
        return false;
      }

      // Get user's name from profile
      const { data: profile } = await supabase
        .from('profiles')
        .select('first_name, last_name')
        .eq('user_id', user.id)
        .maybeSingle();

      const performerName = profile 
        ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'User'
        : 'User';

      const { error } = await supabase
        .from('device_action_logs')
        .insert({
          user_id: user.id,
          device_id: deviceId,
          action_type: actionType,
          performer_name: performerName,
        });

      if (error) throw error;

      // Refresh the recent actions list
      await fetchRecentActions();
      return true;
    } catch (error) {
      console.error('Error logging action:', error);
      return false;
    }
  }, [fetchRecentActions, toast]);

  useEffect(() => {
    fetchRecentActions();
  }, [fetchRecentActions]);

  return {
    recentActions,
    loading,
    logAction,
    refreshActions: fetchRecentActions,
  };
}
