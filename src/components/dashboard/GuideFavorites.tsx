import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardSection } from "./DashboardSection";
import { BookOpen, ArrowRight, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { GuideFavorite } from "@/hooks/useGuideFavorites";
import { useFrontDoorCode } from "@/hooks/useFrontDoorCode";
import { replaceVariables } from "@/components/ui/variable-picker";
import { RichTextContent } from "@/components/ui/rich-text-editor";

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
  const [expandedSectionId, setExpandedSectionId] = useState<string | null>(null);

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
    // Get first 6 lines or first 300 characters (2x previous)
    const lines = processedContent.split('\n').filter(line => line.trim()).slice(0, 6);
    const preview = lines.join('\n');
    return preview.length > 300 ? preview.substring(0, 300) + '...' : preview;
  };

  const handleToggleExpand = (sectionId: string) => {
    setExpandedSectionId(prev => prev === sectionId ? null : sectionId);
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
        {favoritedSections.map((section) => {
          const isExpanded = expandedSectionId === section.id;
          
          return (
            <div
              key={section.id}
              className="p-2.5 rounded-md border bg-card transition-colors"
            >
              <div 
                className="flex items-center justify-between gap-2 cursor-pointer hover:bg-accent/50 -m-2.5 p-2.5 rounded-md"
                onClick={() => handleToggleExpand(section.id)}
              >
                <div className="flex-1 min-w-0">
                  <h4 className="font-semibold text-sm text-foreground truncate">
                    {section.title}
                  </h4>
                  {!isExpanded && (
                    <p className="text-xs text-muted-foreground line-clamp-4 whitespace-pre-wrap">
                      {getPreviewText(section.content)}
                    </p>
                  )}
                </div>
                {isExpanded ? (
                  <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
              </div>
              
              {isExpanded && (
                <div className="mt-2 pt-2 border-t">
                  <RichTextContent 
                    content={section.content} 
                    className="text-sm text-muted-foreground"
                    variableValues={variableValues}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </DashboardSection>
  );
}
