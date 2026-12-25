import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAppSettings } from "./useAppSettings";

interface DeviceFavorite {
  id: string;
  user_id: string;
  device_id: string;
  created_at: string;
}

async function saveFavorite(target: string, wanted: boolean) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Sign in required");
  const result = await fetch("/rest/v1/rpc/set_device_favorite", {
    method: "POST", redirect: "error",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
    body: JSON.stringify({ target, wanted }),
  });
  if (!result.ok) throw new Error("Could not update favorite");
  return { error: null };
}

export function useDeviceFavorites(userId: string | undefined) {
  const [favorites, setFavorites] = useState<DeviceFavorite[]>([]);
  const [favoriteDeviceIds, setFavoriteDeviceIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const { settings } = useAppSettings();

  const fetchFavorites = useCallback(async () => {
    if (!userId) {
      setFavorites([]);
      setFavoriteDeviceIds(new Set());
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('user_device_favorites')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true });

      if (error) throw error;

      const favs = data || [];
      setFavorites(favs);
      setFavoriteDeviceIds(new Set(favs.map(f => f.device_id)));
    } catch (error) {
      console.error('Error fetching favorites:', error);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchFavorites();
  }, [fetchFavorites]);

  const addFavorite = async (deviceId: string): Promise<{ success: boolean; error?: string }> => {
    if (!userId) return { success: false, error: 'Not authenticated' };

    // Check limit
    if (favorites.length >= settings.max_device_favorites) {
      return { 
        success: false, 
        error: `Maximum of ${settings.max_device_favorites} favorites reached` 
      };
    }

    try {
      const { error } = import.meta.env.MODE === "review" && import.meta.env.VITE_LAMP_TEST === "lights"
        ? await saveFavorite(deviceId, true)
        : await supabase
        .from('user_device_favorites')
        .insert({ user_id: userId, device_id: deviceId });

      if (error) {
        if (error.code === '23505') {
          return { success: false, error: 'Device is already a favorite' };
        }
        throw error;
      }

      await fetchFavorites();
      return { success: true };
    } catch (error) {
      console.error('Error adding favorite:', error);
      return { success: false, error: 'Failed to add favorite' };
    }
  };

  const removeFavorite = async (deviceId: string): Promise<{ success: boolean; error?: string }> => {
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const { error } = import.meta.env.MODE === "review" && import.meta.env.VITE_LAMP_TEST === "lights"
        ? await saveFavorite(deviceId, false)
        : await supabase
        .from('user_device_favorites')
        .delete()
        .eq('user_id', userId)
        .eq('device_id', deviceId);

      if (error) throw error;

      await fetchFavorites();
      return { success: true };
    } catch (error) {
      console.error('Error removing favorite:', error);
      return { success: false, error: 'Failed to remove favorite' };
    }
  };

  const toggleFavorite = async (deviceId: string): Promise<{ success: boolean; error?: string }> => {
    if (favoriteDeviceIds.has(deviceId)) {
      return removeFavorite(deviceId);
    } else {
      return addFavorite(deviceId);
    }
  };

  const isFavorite = (deviceId: string): boolean => {
    return favoriteDeviceIds.has(deviceId);
  };

  const canAddMore = (): boolean => {
    return favorites.length < settings.max_device_favorites;
  };

  return {
    favorites,
    favoriteDeviceIds,
    loading,
    addFavorite,
    removeFavorite,
    toggleFavorite,
    isFavorite,
    canAddMore,
    maxFavorites: settings.max_device_favorites,
    currentCount: favorites.length,
    refreshFavorites: fetchFavorites,
  };
}
