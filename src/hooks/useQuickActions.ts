import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Automation, AutomationAction, TriggerType } from "./useAutomations";

export interface UserQuickAction {
  id: string;
  user_id: string;
  automation_id: string;
  sort_order: number;
  created_at: string;
  automation?: Automation;
}

const MAX_USER_QUICK_ACTIONS = 8;
const MAX_SYSTEM_QUICK_ACTIONS = 3;

export function useQuickActions() {
  const [userQuickActions, setUserQuickActions] = useState<UserQuickAction[]>([]);
  const [systemQuickActions, setSystemQuickActions] = useState<Automation[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchQuickActions = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Fetch user's quick actions with automation details
      const { data: userActions, error: userError } = await supabase
        .from('user_quick_actions')
        .select('*')
        .eq('user_id', user.id)
        .order('sort_order');

      if (userError) throw userError;

      // Fetch the automations for user quick actions
      if (userActions && userActions.length > 0) {
        const automationIds = userActions.map(a => a.automation_id);
        const { data: automations } = await supabase
          .from('automations')
          .select('*')
          .in('id', automationIds);

        const actionsWithAutomations = userActions.map(action => {
          const rawAutomation = automations?.find(a => a.id === action.automation_id);
          return {
            ...action,
            automation: rawAutomation ? {
              ...rawAutomation,
              trigger_type: rawAutomation.trigger_type as TriggerType,
              actions: (rawAutomation.actions as unknown as AutomationAction[]) || [],
            } : undefined
          };
        });

        setUserQuickActions(actionsWithAutomations);
      } else {
        setUserQuickActions([]);
      }

      // Fetch system-level quick actions (automations with is_system_quick_action = true)
      const { data: systemActions, error: systemError } = await supabase
        .from('automations')
        .select('*')
        .eq('is_system_quick_action', true)
        .eq('trigger_type', 'manual');

      if (systemError) throw systemError;

      setSystemQuickActions((systemActions || []).map(item => ({
        ...item,
        trigger_type: item.trigger_type as TriggerType,
        actions: (item.actions as unknown as AutomationAction[]) || [],
      })));
    } catch (error) {
      console.error('Error fetching quick actions:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const addUserQuickAction = useCallback(async (automationId: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return false;

      // Check current count
      const { count } = await supabase
        .from('user_quick_actions')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id);

      if ((count || 0) >= MAX_USER_QUICK_ACTIONS) {
        toast({
          title: "Limit Reached",
          description: `You can have up to ${MAX_USER_QUICK_ACTIONS} quick actions`,
          variant: "destructive",
        });
        return false;
      }

      const { error } = await supabase
        .from('user_quick_actions')
        .insert({
          user_id: user.id,
          automation_id: automationId,
          sort_order: count || 0,
        });

      if (error) {
        if (error.code === '23505') {
          toast({
            title: "Already Added",
            description: "This automation is already in your quick actions",
            variant: "destructive",
          });
        } else {
          throw error;
        }
        return false;
      }

      toast({
        title: "Success",
        description: "Added to quick actions",
      });

      await fetchQuickActions();
      return true;
    } catch (error) {
      console.error('Error adding quick action:', error);
      toast({
        title: "Error",
        description: "Failed to add quick action",
        variant: "destructive",
      });
      return false;
    }
  }, [fetchQuickActions, toast]);

  const removeUserQuickAction = useCallback(async (automationId: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return false;

      const { error } = await supabase
        .from('user_quick_actions')
        .delete()
        .eq('user_id', user.id)
        .eq('automation_id', automationId);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Removed from quick actions",
      });

      await fetchQuickActions();
      return true;
    } catch (error) {
      console.error('Error removing quick action:', error);
      toast({
        title: "Error",
        description: "Failed to remove quick action",
        variant: "destructive",
      });
      return false;
    }
  }, [fetchQuickActions, toast]);

  const isUserQuickAction = useCallback((automationId: string) => {
    return userQuickActions.some(a => a.automation_id === automationId);
  }, [userQuickActions]);

  const getSystemQuickActionCount = useCallback(() => {
    return systemQuickActions.length;
  }, [systemQuickActions]);

  const canAddSystemQuickAction = useCallback(() => {
    return systemQuickActions.length < MAX_SYSTEM_QUICK_ACTIONS;
  }, [systemQuickActions]);

  const getUserQuickActionCount = useCallback(() => {
    return userQuickActions.length;
  }, [userQuickActions]);

  const canAddUserQuickAction = useCallback(() => {
    return userQuickActions.length < MAX_USER_QUICK_ACTIONS;
  }, [userQuickActions]);

  useEffect(() => {
    fetchQuickActions();
  }, [fetchQuickActions]);

  return {
    userQuickActions,
    systemQuickActions,
    loading,
    addUserQuickAction,
    removeUserQuickAction,
    isUserQuickAction,
    getSystemQuickActionCount,
    canAddSystemQuickAction,
    getUserQuickActionCount,
    canAddUserQuickAction,
    refreshQuickActions: fetchQuickActions,
    MAX_USER_QUICK_ACTIONS,
    MAX_SYSTEM_QUICK_ACTIONS,
  };
}
