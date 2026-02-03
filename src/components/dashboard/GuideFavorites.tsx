import { useNavigate } from "react-router-dom";
import { DashboardSection } from "./DashboardSection";
import { BookOpen, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { GuideFavorite } from "@/hooks/useGuideFavorites";
import { useFrontDoorCode } from "@/hooks/useFrontDoorCode";
import { replaceVariables } from "@/components/ui/variable-picker";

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
  const { data: frontDoorCode } = useFrontDoorCode();

  // Format expiration message for display
  const formatExpirationMessage = (dateStr: string | null) => {
    if (!dateStr) return "This code does not expire.";
    const date = new Date(dateStr);
    const formattedDate = date.toLocaleDateString(undefined, { 
      weekday: 'short', 
      month: 'short', 
      day: 'numeric',
      year: 'numeric'
    });
    return `This code expires on ${formattedDate}.`;
  };

  // Variable values for substitution
  const variableValues = {
    front_door_code: frontDoorCode?.code || "",
    front_door_code_expires: formatExpirationMessage(frontDoorCode?.expiresAt ?? null),
  };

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
    // Strip HTML tags first
    const strippedContent = content.replace(/<[^>]+>/g, '');
    // Replace variables
    const processedContent = replaceVariables(strippedContent, variableValues);
    // Get first 3 lines or first 150 characters
    const lines = processedContent.split('\n').filter(line => line.trim()).slice(0, 3);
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
      <div className="space-y-2">
        {favoritedSections.map((section) => (
          <div
            key={section.id}
            className="p-2.5 rounded-md border bg-card hover:bg-accent/50 transition-colors cursor-pointer"
            onClick={() => handleNavigateToSection(section.id)}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1 min-w-0">
                <h4 className="font-semibold text-sm text-foreground truncate">
                  {section.title}
                </h4>
                <p className="text-xs text-muted-foreground line-clamp-2 whitespace-pre-wrap">
                  {getPreviewText(section.content)}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-primary shrink-0" />
            </div>
          </div>
        ))}
      </div>
    </DashboardSection>
  );
}
