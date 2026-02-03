import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

/**
 * Hook to check if the current user is in "Preview Only" mode.
 * Preview only users can view the app but cannot control devices or run automations.
 */
export function usePreviewOnly() {
  const { user } = useAuth();

  const { data: isPreviewOnly = false, isLoading } = useQuery({
    queryKey: ["preview-only-status", user?.id],
    queryFn: async (): Promise<boolean> => {
      if (!user?.id) return false;

      const { data, error } = await supabase
        .from("profiles")
        .select("preview_only")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) {
        console.error("Error fetching preview_only status:", error);
        return false;
      }

      return data?.preview_only ?? false;
    },
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  return {
    isPreviewOnly,
    isLoading,
  };
}
