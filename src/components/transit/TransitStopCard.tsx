import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Bus, 
  Train, 
  Star, 
  MapPin, 
  Clock, 
  ExternalLink, 
  Calendar,
  RefreshCw,
  AlertTriangle,
  Edit,
  Trash2,
  Footprints
} from "lucide-react";
import { TransitStop, useTransitArrivals, TransitArrival } from "@/hooks/useTransitStops";
import { cn } from "@/lib/utils";

interface TransitStopCardProps {
  stop: TransitStop;
  isFavorite: boolean;
  canAddFavorite: boolean;
  onToggleFavorite: () => void;
  isAdmin: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  compact?: boolean;
}

export function TransitStopCard({
  stop,
  isFavorite,
  canAddFavorite,
  onToggleFavorite,
  isAdmin,
  onEdit,
  onDelete,
  compact = false,
}: TransitStopCardProps) {
  const { data, isLoading, refetch, isFetching, isError, error } = useTransitArrivals(stop);
  const problem = isError ? (error?.message === "CTA key required" ? "CTA key needed" : "Live arrivals unavailable") : null;
  const arrivals = data?.arrivals || [];

  const TransitIcon = stop.transit_type === 'bus' ? Bus : Train;

  const formatMinutes = (minutes: number | string) => {
    if (minutes === 'Due' || minutes === 0) return 'Due';
    return `${minutes}m`;
  };

  const getArrivalColor = (arrival: TransitArrival) => {
    if (arrival.isApproaching) return 'text-primary font-bold';
    if (arrival.isDelayed) return 'text-destructive';
    return 'text-foreground';
  };

  // Get icon background color based on transit type and L line color
  const getIconBgColor = () => {
    if (stop.transit_type === 'bus') {
      return 'bg-yellow-500';
    }
    const routeLower = stop.route_id.toLowerCase();
    switch (routeLower) {
      case 'red': return 'bg-red-600';
      case 'blue': return 'bg-blue-600';
      case 'brn': case 'brown': return 'bg-amber-700';
      case 'g': case 'green': return 'bg-green-600';
      case 'org': case 'orange': return 'bg-orange-500';
      case 'pink': case 'pnk': return 'bg-pink-500';
      case 'p': case 'purple': return 'bg-purple-600';
      case 'y': case 'yellow': return 'bg-yellow-500';
      default: return 'bg-purple-500';
    }
  };

  // Compact layout for dashboard - single row with inline arrivals
  if (compact) {
    return (
      <div className="flex items-center gap-1.5 py-1.5 px-2 rounded border border-border bg-card hover:bg-muted/50 transition-colors">
        {/* Icon - clickable for directions */}
        {stop.google_maps_url ? (
          <a 
            href={stop.google_maps_url} 
            target="_blank" 
            rel="noopener noreferrer"
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded border border-foreground hover:opacity-80 transition-opacity",
              getIconBgColor()
            )}
            title="Get directions"
          >
            <TransitIcon className="h-3 w-3 text-white" />
          </a>
        ) : (
          <div className={cn(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded border border-foreground",
            getIconBgColor()
          )}>
            <TransitIcon className="h-3 w-3 text-white" />
          </div>
        )}
        
        {/* Stop info - more compact */}
        <div className="min-w-0 flex-1">
          <span className="font-semibold text-xs truncate block leading-tight">{stop.name}</span>
          <span className="text-[10px] text-muted-foreground leading-tight">{stop.direction}</span>
        </div>

        {/* Walk time */}
        <div className="flex items-center gap-0.5 text-[10px] text-muted-foreground shrink-0">
          <Footprints className="h-2.5 w-2.5" />
          <span>{stop.walking_time_minutes}m</span>
        </div>

        {/* Directions link */}
        {stop.google_maps_url && (
          <a 
            href={stop.google_maps_url} 
            target="_blank" 
            rel="noopener noreferrer"
            className="shrink-0 text-primary hover:text-primary/80 transition-colors"
            title="Get directions"
          >
            <MapPin className="h-3.5 w-3.5" />
          </a>
        )}

        {/* Arrivals inline - show fewer on mobile */}
        <div className="flex items-center gap-1 shrink-0">
          {isLoading ? (
            <span className="text-[10px] text-muted-foreground">...</span>
          ) : problem ? (<span className="text-sm text-destructive">{problem}</span>) : arrivals.length === 0 ? (
            <span className="text-[10px] text-muted-foreground">—</span>
          ) : (
            arrivals.slice(0, 2).map((arrival, idx) => (
              <span 
                key={idx} 
                className={cn(
                  "text-[10px] sm:text-xs font-medium px-1 py-0.5 rounded bg-muted",
                  getArrivalColor(arrival)
                )}
              >
                {formatMinutes(arrival.minutesAway)}
              </span>
            ))
          )}
        </div>

        {/* Refresh - smaller on mobile */}
        <Button
          variant="ghost"
          size="icon"
          className="h-5 w-5 sm:h-6 sm:w-6 shrink-0"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={cn("h-2.5 w-2.5 sm:h-3 sm:w-3", isFetching && "animate-spin")} />
        </Button>
      </div>
    );
  }

  // Full layout for Transit page
  return (
    <Card className="card-interactive">
      <CardContent className="p-3">
        <div className="space-y-2">
          {/* Header */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded border-2 border-foreground",
                getIconBgColor()
              )}>
                <TransitIcon className="h-4 w-4 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-sm truncate">{stop.name}</h3>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <span className="font-medium">{stop.route_id}</span>
                  {stop.route_name && <span>· {stop.route_name}</span>}
                  <span>· {stop.direction}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {!(import.meta.env.VITE_COTTAGE_PRODUCTION === "yes") && <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={onToggleFavorite}
                disabled={!isFavorite && !canAddFavorite}
              >
                <Star className={cn(
                  "h-4 w-4",
                  isFavorite ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground"
                )} />
              </Button>}
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => refetch()}
                disabled={isFetching}
              >
                <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
              </Button>
              {isAdmin && (
                <>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onEdit}>
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={onDelete}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Arrivals */}
          <div className="space-y-1">
            {isLoading ? (
              <div className="text-sm text-muted-foreground">Loading arrivals...</div>
            ) : problem ? (<span className="text-sm text-destructive">{problem}</span>) : arrivals.length === 0 ? (
              <div className="text-sm text-muted-foreground">No live predictions</div>
            ) : (
              arrivals.map((arrival, idx) => (
                <div key={idx} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span className={cn("font-semibold min-w-[50px]", getArrivalColor(arrival))}>
                      {formatMinutes(arrival.minutesAway)}
                    </span>
                    <span className="text-muted-foreground truncate">
                      to {arrival.destination}
                    </span>
                    {arrival.isDelayed && (
                      <AlertTriangle className="h-3 w-3 text-destructive shrink-0" />
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer info */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t text-xs text-muted-foreground">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                <span>{stop.walking_time_minutes} min walk</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {stop.google_maps_url && (
                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" asChild>
                  <a href={stop.google_maps_url} target="_blank" rel="noopener noreferrer">
                    <MapPin className="h-3 w-3 mr-1" />
                    Directions
                  </a>
                </Button>
              )}
              {stop.schedule_url && (
                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" asChild>
                  <a href={stop.schedule_url} target="_blank" rel="noopener noreferrer">
                    <Calendar className="h-3 w-3 mr-1" />
                    Schedule
                  </a>
                </Button>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
