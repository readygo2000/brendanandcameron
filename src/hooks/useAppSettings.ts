import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

interface AppSettings {
  max_device_favorites: number;
  session_length_days: number;
}

const DEFAULT_SETTINGS: AppSettings = {
  max_device_favorites: 6,
  session_length_days: 5,
};

export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const fetchSettings = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('app_settings')
        .select('key, value');

      if (error) throw error;

      const settingsMap: AppSettings = { ...DEFAULT_SETTINGS };
      (data || []).forEach((item: { key: string; value: string }) => {
        if (item.key === 'max_device_favorites') {
          settingsMap.max_device_favorites = parseInt(item.value, 10) || 6;
        } else if (item.key === 'session_length_days') {
          settingsMap.session_length_days = parseInt(item.value, 10) || 5;
        }
      });

      setSettings(settingsMap);
    } catch (error) {
      console.error('Error fetching app settings:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const updateSetting = async (key: keyof AppSettings, value: string | number) => {
    try {
      const { error } = await supabase
        .from('app_settings')
        .update({ value: String(value) })
        .eq('key', key);

      if (error) throw error;

      setSettings(prev => ({
        ...prev,
        [key]: typeof value === 'number' ? value : parseInt(value, 10) || prev[key],
      }));

      return { success: true };
    } catch (error) {
      console.error('Error updating setting:', error);
      return { success: false, error };
    }
  };

  return {
    settings,
    loading,
    updateSetting,
    refreshSettings: fetchSettings,
  };
}
