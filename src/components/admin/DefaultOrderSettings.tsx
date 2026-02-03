import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronUp, ChevronDown, GripVertical, LayoutDashboard, BookOpen, Eye } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DashboardSection } from "@/hooks/useUserSettings";
import { usePreviewMode } from "@/contexts/PreviewModeContext";
import { Separator } from "@/components/ui/separator";

const DASHBOARD_SECTION_LABELS: Record<DashboardSection, string> = {
  guide_favorites: "Guide Highlights",
  quick_actions: "Shortcuts",
  transit_favorites: "Transit",
  favorites: "Favorite Devices",
  recent_actions: "Recent Actions",
  upcoming_automations: "Upcoming Automations",
};

const ALL_SECTIONS: DashboardSection[] = [
  "guide_favorites",
  "quick_actions",
  "transit_favorites",
  "favorites",
  "recent_actions",
  "upcoming_automations",
];

interface GuideSection {
  id: string;
  title: string;
  sort_order: number;
}

export function DefaultOrderSettings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isPreviewMode, enablePreviewMode, disablePreviewMode } = usePreviewMode();

  // Fetch default dashboard order from app_settings
  const { data: dashboardOrder = ALL_SECTIONS } = useQuery({
    queryKey: ['default-dashboard-order'],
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
          // Ensure all sections are included
          const result = [...parsed];
          ALL_SECTIONS.forEach(section => {
            if (!result.includes(section)) {
              result.push(section);
            }
          });
          return result;
        } catch {
          return ALL_SECTIONS;
        }
      }
      return ALL_SECTIONS;
    },
  });

  // Fetch guide sections for ordering
  const { data: guideSections = [] } = useQuery({
    queryKey: ['guide-sections-order'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('guide_sections')
        .select('id, title, sort_order')
        .order('sort_order', { ascending: true });

      if (error) throw error;
      return data as GuideSection[];
    },
  });

  const [localDashboardOrder, setLocalDashboardOrder] = useState<DashboardSection[]>(ALL_SECTIONS);
  const [localGuideOrder, setLocalGuideOrder] = useState<GuideSection[]>([]);

  useEffect(() => {
    setLocalDashboardOrder(dashboardOrder);
  }, [dashboardOrder]);

  useEffect(() => {
    setLocalGuideOrder(guideSections);
  }, [guideSections]);

  // Save dashboard order
  const saveDashboardOrderMutation = useMutation({
    mutationFn: async (order: DashboardSection[]) => {
      const { data: existing } = await supabase
        .from('app_settings')
        .select('id')
        .eq('key', 'default_dashboard_order')
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from('app_settings')
          .update({ value: JSON.stringify(order) })
          .eq('key', 'default_dashboard_order');
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('app_settings')
          .insert({ key: 'default_dashboard_order', value: JSON.stringify(order) });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['default-dashboard-order'] });
      toast({ title: "Saved", description: "Default dashboard order updated" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save order", variant: "destructive" });
    },
  });

  // Save guide sections order
  const saveGuideOrderMutation = useMutation({
    mutationFn: async (sections: GuideSection[]) => {
      for (let i = 0; i < sections.length; i++) {
        const { error } = await supabase
          .from('guide_sections')
          .update({ sort_order: i })
          .eq('id', sections[i].id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['guide-sections-order'] });
      queryClient.invalidateQueries({ queryKey: ['guide-sections'] });
      toast({ title: "Saved", description: "Guide section order updated" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save order", variant: "destructive" });
    },
  });

  const moveDashboardSection = (index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= localDashboardOrder.length) return;

    const newOrder = [...localDashboardOrder];
    [newOrder[index], newOrder[newIndex]] = [newOrder[newIndex], newOrder[index]];
    setLocalDashboardOrder(newOrder);
  };

  const moveGuideSection = (index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= localGuideOrder.length) return;

    const newOrder = [...localGuideOrder];
    [newOrder[index], newOrder[newIndex]] = [newOrder[newIndex], newOrder[index]];
    setLocalGuideOrder(newOrder);
  };

  const dashboardOrderChanged = JSON.stringify(localDashboardOrder) !== JSON.stringify(dashboardOrder);
  const guideOrderChanged = JSON.stringify(localGuideOrder.map(s => s.id)) !== JSON.stringify(guideSections.map(s => s.id));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LayoutDashboard className="h-5 w-5" />
          Default Order Settings
        </CardTitle>
        <CardDescription>
          Set the default order of Dashboard sections and Guide sections for new users
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Dashboard Sections Order */}
        <div className="space-y-3">
          <h4 className="font-medium text-sm">Dashboard Sections (for new users)</h4>
          <div className="space-y-1">
            {localDashboardOrder.map((section, index) => (
              <div
                key={section}
                className="flex items-center gap-2 p-2 rounded border bg-card"
              >
                <GripVertical className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1 text-sm">{DASHBOARD_SECTION_LABELS[section]}</span>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => moveDashboardSection(index, 'up')}
                    disabled={index === 0}
                  >
                    <ChevronUp className="h-3 w-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => moveDashboardSection(index, 'down')}
                    disabled={index === localDashboardOrder.length - 1}
                  >
                    <ChevronDown className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          {dashboardOrderChanged && (
            <Button
              size="sm"
              onClick={() => saveDashboardOrderMutation.mutate(localDashboardOrder)}
              disabled={saveDashboardOrderMutation.isPending}
            >
              Save Dashboard Order
            </Button>
          )}
        </div>

        {/* Guide Sections Order */}
        {localGuideOrder.length > 0 && (
          <div className="space-y-3">
            <h4 className="font-medium text-sm flex items-center gap-2">
              <BookOpen className="h-4 w-4" />
              Guide Sections Order
            </h4>
            <div className="space-y-1">
              {localGuideOrder.map((section, index) => (
                <div
                  key={section.id}
                  className="flex items-center gap-2 p-2 rounded border bg-card"
                >
                  <GripVertical className="h-4 w-4 text-muted-foreground" />
                  <span className="flex-1 text-sm truncate">{section.title}</span>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => moveGuideSection(index, 'up')}
                      disabled={index === 0}
                    >
                      <ChevronUp className="h-3 w-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => moveGuideSection(index, 'down')}
                      disabled={index === localGuideOrder.length - 1}
                    >
                      <ChevronDown className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            {guideOrderChanged && (
              <Button
                size="sm"
                onClick={() => saveGuideOrderMutation.mutate(localGuideOrder)}
                disabled={saveGuideOrderMutation.isPending}
              >
                Save Guide Order
              </Button>
            )}
          </div>
        )}

        {/* Preview Mode Section */}
        <Separator />
        <div className="space-y-3">
          <h4 className="font-medium text-sm flex items-center gap-2">
            <Eye className="h-4 w-4" />
            Preview as New User
          </h4>
          <p className="text-sm text-muted-foreground">
            Temporarily view the app as a new user would see it, with default settings and favorites.
          </p>
          {isPreviewMode ? (
            <Button
              variant="outline"
              size="sm"
              onClick={disablePreviewMode}
            >
              Exit Preview Mode
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={enablePreviewMode}
            >
              <Eye className="h-4 w-4 mr-2" />
              Enter Preview Mode
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
