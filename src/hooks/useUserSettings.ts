import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export type DeviceViewMode = "tile" | "list";

interface UserSettings {
  device_view_mode: DeviceViewMode;
}

const DEFAULT_SETTINGS: UserSettings = {
  device_view_mode: "tile",
};

export function useUserSettings(userId: string | undefined) {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const fetchSettings = useCallback(async () => {
    if (!userId) {
      setSettings(DEFAULT_SETTINGS);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('user_settings')
        .select('device_view_mode')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setSettings({
          device_view_mode: (data.device_view_mode as DeviceViewMode) || "tile",
        });
      } else {
        // No settings yet, use defaults
        setSettings(DEFAULT_SETTINGS);
      }
    } catch (error) {
      console.error('Error fetching user settings:', error);
      setSettings(DEFAULT_SETTINGS);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const updateDeviceViewMode = async (mode: DeviceViewMode): Promise<{ success: boolean; error?: string }> => {
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      // Check if settings exist
      const { data: existing } = await supabase
        .from('user_settings')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle();

      if (existing) {
        // Update existing
        const { error } = await supabase
          .from('user_settings')
          .update({ device_view_mode: mode })
          .eq('user_id', userId);

        if (error) throw error;
      } else {
        // Insert new
        const { error } = await supabase
          .from('user_settings')
          .insert({ user_id: userId, device_view_mode: mode });

        if (error) throw error;
      }

      setSettings(prev => ({ ...prev, device_view_mode: mode }));
      return { success: true };
    } catch (error) {
      console.error('Error updating view mode:', error);
      return { success: false, error: 'Failed to save preference' };
    }
  };

  return {
    settings,
    loading,
    updateDeviceViewMode,
    refetch: fetchSettings,
  };
}
