import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface FrontDoorCode {
  code: string | null;
  expiresAt: string | null;
  isExpired: boolean;
}

export function useFrontDoorCode() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["front-door-code", user?.id],
    queryFn: async (): Promise<FrontDoorCode> => {
      if (!user?.id) {
        return { code: null, expiresAt: null, isExpired: false };
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("front_door_code, front_door_code_expires_at")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) {
        console.error("Error fetching front door code:", error);
        return { code: null, expiresAt: null, isExpired: false };
      }

      const expiresAt = data?.front_door_code_expires_at;
      const isExpired = expiresAt ? new Date(expiresAt) < new Date() : false;

      return {
        code: data?.front_door_code || null,
        expiresAt: expiresAt || null,
        isExpired,
      };
    },
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}
