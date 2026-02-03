import { useNavigate } from "react-router-dom";
import { DashboardSection } from "./DashboardSection";
import { Train, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { TransitFavorite } from "@/hooks/useTransitFavorites";
import { TransitStop, TransitArrival } from "@/hooks/useTransitStops";
import { TransitStopCard } from "@/components/transit/TransitStopCard";

interface TransitFavoritesProps {
  favorites: TransitFavorite[];
  showReorderControls?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
}

export function TransitFavorites({
  favorites,
  showReorderControls,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
}: TransitFavoritesProps) {
  const navigate = useNavigate();

  // Fetch transit stops data
  const { data: stops = [] } = useQuery({
    queryKey: ['transit-stops-for-dashboard'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('transit_stops')
        .select('*');
      if (error) throw error;
      return data as TransitStop[];
    },
  });

  // Get the stops that are favorited
  const favoritedStops = favorites
    .map(fav => stops.find(s => s.id === fav.stop_id))
    .filter((s): s is TransitStop => s !== undefined);

  if (favoritedStops.length === 0) {
    return null;
  }

  return (
    <DashboardSection
      title="Transit"
      icon={Train}
      action={{
        label: "View All",
        onClick: () => navigate("/transit"),
      }}
      showDragHandle={showReorderControls}
      onMoveUp={onMoveUp}
      onMoveDown={onMoveDown}
      canMoveUp={canMoveUp}
      canMoveDown={canMoveDown}
    >
      <div className="space-y-2">
        {favoritedStops.map((stop) => (
          <TransitStopCard
            key={stop.id}
            stop={stop}
            isFavorite={true}
            canAddFavorite={false}
            onToggleFavorite={() => {}}
            isAdmin={false}
            compact
          />
        ))}
      </div>
    </DashboardSection>
  );
}
