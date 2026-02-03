import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export interface TransitStop {
  id: string;
  name: string;
  transit_type: "bus" | "rail";
  stop_id: string;
  route_id: string;
  route_name: string | null;
  direction: string;
  destination: string | null;
  walking_time_minutes: number;
  google_maps_url: string | null;
  schedule_url: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TransitArrival {
  arrivalTime: string;
  minutesAway: number | string;
  destination: string;
  route: string;
  routeDirection: string;
  isDelayed: boolean;
  isApproaching: boolean;
  vehicleId: string;
}

export function useTransitStops() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: stops = [], isLoading, refetch } = useQuery({
    queryKey: ['transit-stops'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('transit_stops')
        .select('*')
        .order('sort_order', { ascending: true });
      
      if (error) throw error;
      return data as TransitStop[];
    },
  });

  const createStop = useMutation({
    mutationFn: async (stop: Omit<TransitStop, 'id' | 'created_at' | 'updated_at' | 'sort_order'>) => {
      const maxOrder = stops.reduce((max, s) => Math.max(max, s.sort_order), -1);
      const { data, error } = await supabase
        .from('transit_stops')
        .insert({ ...stop, sort_order: maxOrder + 1 })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transit-stops'] });
      toast({ title: "Stop added", description: "Transit stop has been created." });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const updateStop = useMutation({
    mutationFn: async ({ id, ...updates }: Partial<TransitStop> & { id: string }) => {
      const { error } = await supabase
        .from('transit_stops')
        .update(updates)
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transit-stops'] });
      toast({ title: "Stop updated", description: "Transit stop has been saved." });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const deleteStop = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('transit_stops')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transit-stops'] });
      toast({ title: "Stop deleted", description: "Transit stop has been removed." });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  return {
    stops,
    isLoading,
    refetch,
    createStop,
    updateStop,
    deleteStop,
  };
}

export function useTransitArrivals(stop: TransitStop | null) {
  return useQuery({
    queryKey: ['transit-arrivals', stop?.id],
    queryFn: async () => {
      if (!stop) return { arrivals: [], timestamp: '' };
      
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');

      const params = new URLSearchParams({
        type: stop.transit_type,
        stopId: stop.stop_id,
        routeId: stop.route_id,
        direction: stop.direction,
      });

      const { data, error } = await supabase.functions.invoke('cta-arrivals', {
        body: null,
        headers: {},
      });

      // Use fetch directly for query params
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/cta-arrivals?${params}`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch arrivals');
      }

      return response.json() as Promise<{ arrivals: TransitArrival[]; timestamp: string }>;
    },
    enabled: !!stop,
    refetchInterval: 30000, // Refresh every 30 seconds
    staleTime: 15000, // Consider data stale after 15 seconds
  });
}
