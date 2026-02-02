import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

const MAX_GUIDE_FAVORITES = 3;

export interface GuideFavorite {
  id: string;
  section_id: string;
  sort_order: number;
  show_on_dashboard: boolean;
}

export function useGuideFavorites(userId: string | undefined) {
  const [favorites, setFavorites] = useState<GuideFavorite[]>([]);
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
        .from('user_guide_favorites')
        .select('id, section_id, sort_order, show_on_dashboard')
        .eq('user_id', userId)
        .order('sort_order', { ascending: true });

      if (error) throw error;
      setFavorites(data || []);
    } catch (error) {
      console.error('Error fetching guide favorites:', error);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchFavorites();
  }, [fetchFavorites]);

  const isFavorite = useCallback((sectionId: string) => {
    return favorites.some(f => f.section_id === sectionId);
  }, [favorites]);

  const getFavorite = useCallback((sectionId: string) => {
    return favorites.find(f => f.section_id === sectionId);
  }, [favorites]);

  const canAddMore = favorites.length < MAX_GUIDE_FAVORITES;

  const toggleFavorite = async (sectionId: string): Promise<boolean> => {
    if (!userId) return false;

    const existing = favorites.find(f => f.section_id === sectionId);

    if (existing) {
      // Remove favorite
      const { error } = await supabase
        .from('user_guide_favorites')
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
        toast({ title: "Limit reached", description: `You can only favorite up to ${MAX_GUIDE_FAVORITES} guide sections`, variant: "destructive" });
        return false;
      }

      const maxOrder = favorites.reduce((max, f) => Math.max(max, f.sort_order), -1);
      const { data, error } = await supabase
        .from('user_guide_favorites')
        .insert({ user_id: userId, section_id: sectionId, sort_order: maxOrder + 1 })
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

  const toggleShowOnDashboard = async (sectionId: string): Promise<boolean> => {
    if (!userId) return false;

    const favorite = favorites.find(f => f.section_id === sectionId);
    if (!favorite) return false;

    const newValue = !favorite.show_on_dashboard;
    const { error } = await supabase
      .from('user_guide_favorites')
      .update({ show_on_dashboard: newValue })
      .eq('id', favorite.id);

    if (error) {
      toast({ title: "Error", description: "Failed to update setting", variant: "destructive" });
      return false;
    }

    setFavorites(prev => prev.map(f => 
      f.id === favorite.id ? { ...f, show_on_dashboard: newValue } : f
    ));
    return true;
  };

  const reorderFavorites = async (sectionId: string, direction: 'up' | 'down'): Promise<boolean> => {
    if (!userId) return false;

    const currentIndex = favorites.findIndex(f => f.section_id === sectionId);
    if (currentIndex === -1) return false;

    const newIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (newIndex < 0 || newIndex >= favorites.length) return false;

    const newFavorites = [...favorites];
    [newFavorites[currentIndex], newFavorites[newIndex]] = [newFavorites[newIndex], newFavorites[currentIndex]];

    // Update sort orders
    const updates = newFavorites.map((f, index) => ({
      id: f.id,
      sort_order: index,
    }));

    try {
      for (const update of updates) {
        const { error } = await supabase
          .from('user_guide_favorites')
          .update({ sort_order: update.sort_order })
          .eq('id', update.id);
        if (error) throw error;
      }

      setFavorites(newFavorites.map((f, index) => ({ ...f, sort_order: index })));
      return true;
    } catch (error) {
      toast({ title: "Error", description: "Failed to reorder favorites", variant: "destructive" });
      return false;
    }
  };

  const favoriteSectionIds = favorites.map(f => f.section_id);
  const dashboardFavorites = favorites.filter(f => f.show_on_dashboard);

  return {
    favorites,
    loading,
    isFavorite,
    getFavorite,
    canAddMore,
    toggleFavorite,
    toggleShowOnDashboard,
    reorderFavorites,
    favoriteSectionIds,
    dashboardFavorites,
    refetch: fetchFavorites,
  };
}
