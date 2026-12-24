import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface FrontDoorCode {
  code: string | null;
  expiresAt: string | null;
  isExpired: boolean;
}

export function useFrontDoorCode() {
  const { user } = useAuth(false);

  return useQuery({
    queryKey: ["front-door-code", user?.id],
    queryFn: async (): Promise<FrontDoorCode> => {
      if (!user?.id) {
        console.log("[useFrontDoorCode] No user ID available");
        return { code: null, expiresAt: null, isExpired: false };
      }

      console.log("[useFrontDoorCode] Fetching for user:", user.id);
      
      const { data, error } = await supabase
        .from("profiles")
        .select("front_door_code, front_door_code_expires_at")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) {
        console.error("[useFrontDoorCode] Error fetching:", error);
        return { code: null, expiresAt: null, isExpired: false };
      }

      console.log("[useFrontDoorCode] Data received:", data);

      const expiresAt = data?.front_door_code_expires_at;
      const isExpired = expiresAt ? new Date(expiresAt) < new Date() : false;

      return {
        code: data?.front_door_code || null,
        expiresAt: expiresAt || null,
        isExpired,
      };
    },
    enabled: !!user?.id,
    staleTime: 1 * 60 * 1000, // 1 minute (reduced from 5)
  });
}
