import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Json } from "@/integrations/supabase/types";

export interface AutomationAction {
  deviceId: string;
  actionType: string;
}

export type TriggerType = 'manual' | 'scheduled';

export interface Automation {
  id: string;
  name: string;
  enabled: boolean;
  trigger_type: TriggerType;
  schedule_time: string;
  schedule_days: number[];
  actions: AutomationAction[];
  default_for_new_users: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export function useAutomations() {
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchAutomations = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('automations')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const parsed = (data || []).map((item) => ({
        ...item,
        trigger_type: (item.trigger_type as TriggerType) || 'scheduled',
        default_for_new_users: item.default_for_new_users ?? false,
        actions: (item.actions as unknown as AutomationAction[]) || [],
      }));

      setAutomations(parsed);
    } catch (error) {
      console.error('Error fetching automations:', error);
      toast({
        title: "Error",
        description: "Failed to load automations",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const createAutomation = useCallback(async (automation: Omit<Automation, 'id' | 'created_by' | 'created_at' | 'updated_at'>) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast({
          title: "Error",
          description: "You must be logged in to create automations",
          variant: "destructive",
        });
        return null;
      }

      const { data, error } = await supabase
        .from('automations')
        .insert({
          name: automation.name,
          enabled: automation.enabled,
          trigger_type: automation.trigger_type,
          schedule_time: automation.schedule_time,
          schedule_days: automation.schedule_days,
          actions: automation.actions as unknown as Json,
          default_for_new_users: automation.default_for_new_users,
          created_by: user.id,
        })
        .select()
        .single();

      if (error) throw error;

      toast({
        title: "Success",
        description: "Automation created successfully",
      });

      await fetchAutomations();
      return data;
    } catch (error) {
      console.error('Error creating automation:', error);
      toast({
        title: "Error",
        description: "Failed to create automation",
        variant: "destructive",
      });
      return null;
    }
  }, [fetchAutomations, toast]);

  const updateAutomation = useCallback(async (id: string, updates: Partial<Omit<Automation, 'id' | 'created_by' | 'created_at' | 'updated_at'>>) => {
    try {
      const updateData = { ...updates } as Partial<Automation> & { actions?: Json };
      if (updates.actions) {
        updateData.actions = updates.actions as unknown as Json;
      }

      const { error } = await supabase
        .from('automations')
        .update(updateData as never)
        .eq('id', id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Automation updated successfully",
      });

      await fetchAutomations();
      return true;
    } catch (error) {
      console.error('Error updating automation:', error);
      toast({
        title: "Error",
        description: "Failed to update automation",
        variant: "destructive",
      });
      return false;
    }
  }, [fetchAutomations, toast]);

  const deleteAutomation = useCallback(async (id: string) => {
    try {
      const { error } = await supabase
        .from('automations')
        .delete()
        .eq('id', id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Automation deleted successfully",
      });

      await fetchAutomations();
      return true;
    } catch (error) {
      console.error('Error deleting automation:', error);
      toast({
        title: "Error",
        description: "Failed to delete automation",
        variant: "destructive",
      });
      return false;
    }
  }, [fetchAutomations, toast]);

  const toggleAutomation = useCallback(async (id: string, enabled: boolean) => {
    return updateAutomation(id, { enabled });
  }, [updateAutomation]);

  useEffect(() => {
    fetchAutomations();
  }, [fetchAutomations]);

  return {
    automations,
    loading,
    createAutomation,
    updateAutomation,
    deleteAutomation,
    toggleAutomation,
    refreshAutomations: fetchAutomations,
  };
}
