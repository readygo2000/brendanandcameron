import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DashboardSection } from "@/hooks/useUserSettings";

const FALLBACK_SECTION_ORDER: DashboardSection[] = [
  "guide_favorites",
  "quick_actions",
  "transit_favorites",
  "favorites",
  "recent_actions",
  "upcoming_automations"
];

export interface DefaultGuideFavorite {
  id: string;
  section_id: string;
  sort_order: number;
  show_on_dashboard: boolean;
}

export interface DefaultTransitFavorite {
  id: string;
  stop_id: string;
  sort_order: number;
}

export function usePreviewDefaults() {
  // Fetch default dashboard order
  const { data: defaultDashboardOrder = FALLBACK_SECTION_ORDER } = useQuery({
    queryKey: ['preview-default-dashboard-order'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'default_dashboard_order')
        .maybeSingle();

      if (error) throw error;
      if (data?.value) {
        try {
          const parsed = JSON.parse(data.value) as DashboardSection[];
          const result = [...parsed];
          FALLBACK_SECTION_ORDER.forEach(section => {
            if (!result.includes(section)) {
              result.push(section);
            }
          });
          return result;
        } catch {
          return FALLBACK_SECTION_ORDER;
        }
      }
      return FALLBACK_SECTION_ORDER;
    },
  });

  // Fetch default guide favorites (sections marked as default_for_new_users)
  const { data: defaultGuideFavorites = [] } = useQuery({
    queryKey: ['preview-default-guide-favorites'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('guide_sections')
        .select('id, sort_order')
        .eq('default_for_new_users', true)
        .order('sort_order', { ascending: true })
        .limit(3);

      if (error) throw error;
      return (data || []).map((section, index) => ({
        id: `preview-${section.id}`,
        section_id: section.id,
        sort_order: index,
        show_on_dashboard: true,
      })) as DefaultGuideFavorite[];
    },
  });

  // Fetch default transit favorites (stops marked as default_for_new_users)
  const { data: defaultTransitFavorites = [] } = useQuery({
    queryKey: ['preview-default-transit-favorites'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('transit_stops')
        .select('id, sort_order')
        .eq('default_for_new_users', true)
        .order('sort_order', { ascending: true })
        .limit(4);

      if (error) throw error;
      return (data || []).map((stop, index) => ({
        id: `preview-${stop.id}`,
        stop_id: stop.id,
        sort_order: index,
      })) as DefaultTransitFavorite[];
    },
  });

  return {
    defaultDashboardOrder,
    defaultGuideFavorites,
    defaultTransitFavorites,
  };
}
