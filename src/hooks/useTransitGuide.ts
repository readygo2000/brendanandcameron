import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export interface TransitGuide {
  id: string;
  title: string;
  content: string;
  updated_at: string;
}

export function useTransitGuide() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: guide, isLoading } = useQuery({
    queryKey: ['transit-guide'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('transit_guide')
        .select('*')
        .limit(1)
        .single();
      
      if (error) throw error;
      return data as TransitGuide;
    },
  });

  const updateGuide = useMutation({
    mutationFn: async ({ title, content }: { title: string; content: string }) => {
      if (!guide) throw new Error('No guide found');
      
      const { error } = await supabase
        .from('transit_guide')
        .update({ title, content })
        .eq('id', guide.id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transit-guide'] });
      toast({ title: "Saved", description: "Transit guide has been updated." });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  return {
    guide,
    isLoading,
    updateGuide,
  };
}
