import { useNavigate } from "react-router-dom";
import { DashboardSection } from "./DashboardSection";
import { BookOpen, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { GuideFavorite } from "@/hooks/useGuideFavorites";

interface GuideFavoritesProps {
  dashboardFavorites: GuideFavorite[];
  showReorderControls?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
}

interface GuideSection {
  id: string;
  title: string;
  content: string;
}

export function GuideFavorites({
  dashboardFavorites,
  showReorderControls,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
}: GuideFavoritesProps) {
  const navigate = useNavigate();

  // Fetch guide sections data
  const { data: sections = [] } = useQuery({
    queryKey: ['guide-sections-for-dashboard'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('guide_sections')
        .select('id, title, content');
      if (error) throw error;
      return data as GuideSection[];
    },
  });

  // Get the sections that are favorited and enabled for dashboard
  const favoritedSections = dashboardFavorites
    .map(fav => sections.find(s => s.id === fav.section_id))
    .filter((s): s is GuideSection => s !== undefined);

  if (favoritedSections.length === 0) {
    return null;
  }

  const getPreviewText = (content: string) => {
    // Get first 3 lines or first 150 characters
    const lines = content.split('\n').filter(line => line.trim()).slice(0, 3);
    const preview = lines.join('\n');
    return preview.length > 150 ? preview.substring(0, 150) + '...' : preview;
  };

  const handleNavigateToSection = (sectionId: string) => {
    navigate(`/guide?section=${sectionId}`);
  };

  return (
    <DashboardSection
      title="Guide Highlights"
      icon={BookOpen}
      action={{
        label: "View Guide",
        onClick: () => navigate("/guide"),
      }}
      showDragHandle={showReorderControls}
      onMoveUp={onMoveUp}
      onMoveDown={onMoveDown}
      canMoveUp={canMoveUp}
      canMoveDown={canMoveDown}
    >
      <div className="space-y-3">
        {favoritedSections.map((section) => (
          <div
            key={section.id}
            className="p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <h4 className="font-semibold text-sm text-foreground mb-1">
                  {section.title}
                </h4>
                <p className="text-xs text-muted-foreground line-clamp-3 whitespace-pre-wrap">
                  {getPreviewText(section.content)}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="shrink-0 text-primary hover:text-primary/80"
                onClick={() => handleNavigateToSection(section.id)}
              >
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </DashboardSection>
  );
}
