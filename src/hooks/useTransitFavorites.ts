import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

const MAX_TRANSIT_FAVORITES = 4;

export interface TransitFavorite {
  id: string;
  stop_id: string;
  sort_order: number;
}

export function useTransitFavorites(userId: string | undefined) {
  const [favorites, setFavorites] = useState<TransitFavorite[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchFavorites = useCallback(async () => {
    if (!userId) {
      setFavorites([]);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('user_transit_favorites')
        .select('id, stop_id, sort_order')
        .eq('user_id', userId)
        .order('sort_order', { ascending: true });

      if (error) throw error;
      setFavorites(data || []);
    } catch (error) {
      console.error('Error fetching transit favorites:', error);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchFavorites();
  }, [fetchFavorites]);

  const isFavorite = useCallback((stopId: string) => {
    return favorites.some(f => f.stop_id === stopId);
  }, [favorites]);

  const canAddMore = favorites.length < MAX_TRANSIT_FAVORITES;

  const toggleFavorite = async (stopId: string): Promise<boolean> => {
    if (!userId) return false;

    const existing = favorites.find(f => f.stop_id === stopId);

    if (existing) {
      // Remove favorite
      const { error } = await supabase
        .from('user_transit_favorites')
        .delete()
        .eq('id', existing.id);

      if (error) {
        toast({ title: "Error", description: "Failed to remove favorite", variant: "destructive" });
        return false;
      }

      setFavorites(prev => prev.filter(f => f.id !== existing.id));
      return true;
    } else {
      // Add favorite
      if (!canAddMore) {
        toast({ 
          title: "Limit reached", 
          description: `You can only favorite up to ${MAX_TRANSIT_FAVORITES} transit stops`, 
          variant: "destructive" 
        });
        return false;
      }

      const maxOrder = favorites.reduce((max, f) => Math.max(max, f.sort_order), -1);
      const { data, error } = await supabase
        .from('user_transit_favorites')
        .insert({ user_id: userId, stop_id: stopId, sort_order: maxOrder + 1 })
        .select()
        .single();

      if (error) {
        toast({ title: "Error", description: "Failed to add favorite", variant: "destructive" });
        return false;
      }

      setFavorites(prev => [...prev, data]);
      return true;
    }
  };

  const favoriteStopIds = favorites.map(f => f.stop_id);

  return {
    favorites,
    loading,
    isFavorite,
    canAddMore,
    toggleFavorite,
    favoriteStopIds,
    refetch: fetchFavorites,
    maxFavorites: MAX_TRANSIT_FAVORITES,
  };
}
