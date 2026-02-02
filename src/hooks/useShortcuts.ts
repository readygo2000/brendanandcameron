import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Automation, AutomationAction, TriggerType } from "./useAutomations";

export type ShortcutType = 'automation' | 'device_action';

export interface UserShortcut {
  id: string;
  user_id: string;
  shortcut_type: ShortcutType;
  automation_id: string | null;
  device_id: string | null;
  action_type: string | null;
  sort_order: number;
  created_at: string;
  // Populated data
  automation?: Automation;
  device?: {
    id: string;
    name: string;
    device_type: string | null;
    room: string | null;
  };
}

const MAX_SHORTCUTS = 8;

export function useShortcuts() {
  const [shortcuts, setShortcuts] = useState<UserShortcut[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchShortcuts = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: shortcutsData, error } = await supabase
        .from('user_shortcuts')
        .select('*')
        .eq('user_id', user.id)
        .order('sort_order');

      if (error) throw error;

      if (!shortcutsData || shortcutsData.length === 0) {
        setShortcuts([]);
        return;
      }

      // Fetch automation details for automation shortcuts
      const automationIds = shortcutsData
        .filter(s => s.shortcut_type === 'automation' && s.automation_id)
        .map(s => s.automation_id!);
      
      let automationsMap: Record<string, Automation> = {};
      if (automationIds.length > 0) {
        const { data: automations } = await supabase
          .from('automations')
          .select('*')
          .in('id', automationIds);

        if (automations) {
          automationsMap = automations.reduce((acc, a) => {
            acc[a.id] = {
              ...a,
              trigger_type: a.trigger_type as TriggerType,
              default_for_new_users: a.default_for_new_users ?? false,
              actions: (a.actions as unknown as AutomationAction[]) || [],
            };
            return acc;
          }, {} as Record<string, Automation>);
        }
      }

      // Fetch device details for device action shortcuts
      const deviceIds = shortcutsData
        .filter(s => s.shortcut_type === 'device_action' && s.device_id)
        .map(s => s.device_id!);

      let devicesMap: Record<string, UserShortcut['device']> = {};
      if (deviceIds.length > 0) {
        const { data: devices } = await supabase
          .from('devices')
          .select('id, name, device_type, room')
          .in('id', deviceIds);

        if (devices) {
          devicesMap = devices.reduce((acc, d) => {
            acc[d.id] = d;
            return acc;
          }, {} as Record<string, UserShortcut['device']>);
        }
      }

      // Combine data
      const enrichedShortcuts: UserShortcut[] = shortcutsData.map(s => ({
        ...s,
        shortcut_type: s.shortcut_type as ShortcutType,
        automation: s.automation_id ? automationsMap[s.automation_id] : undefined,
        device: s.device_id ? devicesMap[s.device_id] : undefined,
      }));

      setShortcuts(enrichedShortcuts);
    } catch (error) {
      console.error('Error fetching shortcuts:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const addAutomationShortcut = useCallback(async (automationId: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return false;

      // Check current count
      const { count } = await supabase
        .from('user_shortcuts')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id);

      if ((count || 0) >= MAX_SHORTCUTS) {
        toast({
          title: "Limit Reached",
          description: `You can have up to ${MAX_SHORTCUTS} shortcuts`,
          variant: "destructive",
        });
        return false;
      }

      const { error } = await supabase
        .from('user_shortcuts')
        .insert({
          user_id: user.id,
          shortcut_type: 'automation',
          automation_id: automationId,
          sort_order: count || 0,
        });

      if (error) {
        if (error.code === '23505') {
          toast({
            title: "Already Added",
            description: "This automation is already in your shortcuts",
            variant: "destructive",
          });
        } else {
          throw error;
        }
        return false;
      }

      toast({
        title: "Success",
        description: "Added to shortcuts",
      });

      await fetchShortcuts();
      return true;
    } catch (error) {
      console.error('Error adding automation shortcut:', error);
      toast({
        title: "Error",
        description: "Failed to add shortcut",
        variant: "destructive",
      });
      return false;
    }
  }, [fetchShortcuts, toast]);

  const addDeviceActionShortcut = useCallback(async (deviceId: string, actionType: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return false;

      // Check current count
      const { count } = await supabase
        .from('user_shortcuts')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id);

      if ((count || 0) >= MAX_SHORTCUTS) {
        toast({
          title: "Limit Reached",
          description: `You can have up to ${MAX_SHORTCUTS} shortcuts`,
          variant: "destructive",
        });
        return false;
      }

      const { error } = await supabase
        .from('user_shortcuts')
        .insert({
          user_id: user.id,
          shortcut_type: 'device_action',
          device_id: deviceId,
          action_type: actionType,
          sort_order: count || 0,
        });

      if (error) {
        if (error.code === '23505') {
          toast({
            title: "Already Added",
            description: "This action is already in your shortcuts",
            variant: "destructive",
          });
        } else {
          throw error;
        }
        return false;
      }

      toast({
        title: "Success",
        description: "Added to shortcuts",
      });

      await fetchShortcuts();
      return true;
    } catch (error) {
      console.error('Error adding device action shortcut:', error);
      toast({
        title: "Error",
        description: "Failed to add shortcut",
        variant: "destructive",
      });
      return false;
    }
  }, [fetchShortcuts, toast]);

  const removeShortcut = useCallback(async (shortcutId: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return false;

      const { error } = await supabase
        .from('user_shortcuts')
        .delete()
        .eq('id', shortcutId)
        .eq('user_id', user.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Removed from shortcuts",
      });

      await fetchShortcuts();
      return true;
    } catch (error) {
      console.error('Error removing shortcut:', error);
      toast({
        title: "Error",
        description: "Failed to remove shortcut",
        variant: "destructive",
      });
      return false;
    }
  }, [fetchShortcuts, toast]);

  const isAutomationShortcut = useCallback((automationId: string) => {
    return shortcuts.some(s => s.shortcut_type === 'automation' && s.automation_id === automationId);
  }, [shortcuts]);

  const isDeviceActionShortcut = useCallback((deviceId: string, actionType: string) => {
    return shortcuts.some(
      s => s.shortcut_type === 'device_action' && s.device_id === deviceId && s.action_type === actionType
    );
  }, [shortcuts]);

  const getShortcutId = useCallback((deviceId: string, actionType: string): string | null => {
    const shortcut = shortcuts.find(
      s => s.shortcut_type === 'device_action' && s.device_id === deviceId && s.action_type === actionType
    );
    return shortcut?.id ?? null;
  }, [shortcuts]);

  const getAutomationShortcutId = useCallback((automationId: string): string | null => {
    const shortcut = shortcuts.find(
      s => s.shortcut_type === 'automation' && s.automation_id === automationId
    );
    return shortcut?.id ?? null;
  }, [shortcuts]);

  const canAddMore = useCallback(() => {
    return shortcuts.length < MAX_SHORTCUTS;
  }, [shortcuts]);

  useEffect(() => {
    fetchShortcuts();
  }, [fetchShortcuts]);

  return {
    shortcuts,
    loading,
    addAutomationShortcut,
    addDeviceActionShortcut,
    removeShortcut,
    isAutomationShortcut,
    isDeviceActionShortcut,
    getShortcutId,
    getAutomationShortcutId,
    canAddMore,
    refreshShortcuts: fetchShortcuts,
    MAX_SHORTCUTS,
  };
}
