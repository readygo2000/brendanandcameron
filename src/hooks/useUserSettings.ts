import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export type DeviceViewMode = "tile" | "list";

export type DashboardSection = "favorites" | "quick_actions" | "recent_actions" | "upcoming_automations" | "guide_favorites" | "transit_favorites";

const FALLBACK_SECTION_ORDER: DashboardSection[] = [
  "guide_favorites",
  "quick_actions",
  "transit_favorites",
  "favorites",
  "recent_actions",
  "upcoming_automations"
];

interface UserSettings {
  device_view_mode: DeviceViewMode;
  dashboard_section_order: DashboardSection[];
}

const DEFAULT_SETTINGS: UserSettings = {
  device_view_mode: "tile",
  dashboard_section_order: FALLBACK_SECTION_ORDER,
};

async function fetchDefaultDashboardOrder(): Promise<DashboardSection[]> {
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'default_dashboard_order')
      .maybeSingle();

    if (error) throw error;
    if (data?.value) {
      const parsed = JSON.parse(data.value) as DashboardSection[];
      // Ensure all sections are included
      const result = [...parsed];
      FALLBACK_SECTION_ORDER.forEach(section => {
        if (!result.includes(section)) {
          result.push(section);
        }
      });
      return result;
    }
  } catch (error) {
    console.error('Error fetching default dashboard order:', error);
  }
  return FALLBACK_SECTION_ORDER;
}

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
        .select('device_view_mode, dashboard_section_order')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        // Ensure new sections are included for existing users
        let sectionOrder = (data.dashboard_section_order as DashboardSection[]) || FALLBACK_SECTION_ORDER;
        
        // Add any missing sections from defaults (for backwards compatibility)
        FALLBACK_SECTION_ORDER.forEach(section => {
          if (!sectionOrder.includes(section)) {
            sectionOrder = [...sectionOrder, section];
          }
        });
        
        setSettings({
          device_view_mode: (data.device_view_mode as DeviceViewMode) || "tile",
          dashboard_section_order: sectionOrder,
        });
      } else {
        // New user - fetch admin-configured default order
        const defaultOrder = await fetchDefaultDashboardOrder();
        setSettings({
          ...DEFAULT_SETTINGS,
          dashboard_section_order: defaultOrder,
        });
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
      const { data: existing } = await supabase
        .from('user_settings')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from('user_settings')
          .update({ device_view_mode: mode })
          .eq('user_id', userId);

        if (error) throw error;
      } else {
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

  const updateDashboardSectionOrder = async (order: DashboardSection[]): Promise<{ success: boolean; error?: string }> => {
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const { data: existing } = await supabase
        .from('user_settings')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from('user_settings')
          .update({ dashboard_section_order: order })
          .eq('user_id', userId);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('user_settings')
          .insert({ user_id: userId, dashboard_section_order: order });

        if (error) throw error;
      }

      setSettings(prev => ({ ...prev, dashboard_section_order: order }));
      return { success: true };
    } catch (error) {
      console.error('Error updating section order:', error);
      return { success: false, error: 'Failed to save preference' };
    }
  };

  return {
    settings,
    loading,
    updateDeviceViewMode,
    updateDashboardSectionOrder,
    refetch: fetchSettings,
  };
}
