import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Zap, Play, Plus, Star, StarOff, Loader2 } from "lucide-react";
import { useQuickActions } from "@/hooks/useQuickActions";
import { Automation, AutomationAction } from "@/hooks/useAutomations";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface Device {
  id: string;
  name: string;
  state: Record<string, unknown>;
}

interface QuickActionsProps {
  devices: Device[];
  onTriggerAction: (deviceId: string, actionType: string, webhookUrl: string) => Promise<void>;
  manualAutomations: Automation[];
}

export function QuickActions({ devices, onTriggerAction, manualAutomations }: QuickActionsProps) {
  const { 
    userQuickActions, 
    systemQuickActions, 
    addUserQuickAction, 
    removeUserQuickAction,
    isUserQuickAction,
    canAddUserQuickAction,
    MAX_USER_QUICK_ACTIONS,
  } = useQuickActions();
  const { toast } = useToast();
  const [runningAutomation, setRunningAutomation] = useState<string | null>(null);

  // Combine system and user quick actions, removing duplicates
  const allQuickActions = [
    ...systemQuickActions,
    ...userQuickActions
      .filter(uqa => uqa.automation && !systemQuickActions.some(sqa => sqa.id === uqa.automation_id))
      .map(uqa => uqa.automation!)
  ];

  const getWebhookForAction = (deviceId: string, actionType: string): string => {
    const device = devices.find(d => d.id === deviceId);
    if (!device) return '';

    const state = device.state as Record<string, string>;
    switch (actionType) {
      case 'on': return state.webhookOn || state.webhook100 || '';
      case 'off': return state.webhookOff || '';
      case 'open': return state.webhookOpen || '';
      case 'close': return state.webhookClose || '';
      case 'run': return state.webhookRun || '';
      case '25': return state.webhook25 || '';
      case '50': return state.webhook50 || '';
      case '75': return state.webhook75 || '';
      case '100': return state.webhook100 || '';
      default: return '';
    }
  };

  const runAutomation = async (automation: Automation) => {
    setRunningAutomation(automation.id);
    try {
      for (const action of automation.actions) {
        const webhookUrl = getWebhookForAction(action.deviceId, action.actionType);
        if (webhookUrl) {
          await onTriggerAction(action.deviceId, action.actionType, webhookUrl);
        }
      }
      toast({
        title: "Automation Complete",
        description: `"${automation.name}" has been executed`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to run automation",
        variant: "destructive",
      });
    } finally {
      setRunningAutomation(null);
    }
  };

  const toggleUserQuickAction = async (automationId: string) => {
    if (isUserQuickAction(automationId)) {
      await removeUserQuickAction(automationId);
    } else {
      await addUserQuickAction(automationId);
    }
  };

  // Get available manual automations that aren't already quick actions
  const availableToAdd = manualAutomations.filter(
    a => !systemQuickActions.some(sqa => sqa.id === a.id) && !isUserQuickAction(a.id)
  );

  if (allQuickActions.length === 0 && availableToAdd.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Zap className="h-5 w-5 text-primary" />
            Quick Actions
          </CardTitle>
          <Badge variant="secondary" className="text-xs">
            {userQuickActions.length}/{MAX_USER_QUICK_ACTIONS} personal
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        {allQuickActions.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            No quick actions configured. Add manual automations as quick actions for one-tap control.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {allQuickActions.map((automation) => {
              const isSystem = systemQuickActions.some(sqa => sqa.id === automation.id);
              const isRunning = runningAutomation === automation.id;
              
              return (
                <div
                  key={automation.id}
                  className="relative group"
                >
                  <Button
                    variant="outline"
                    className="w-full h-auto py-3 px-4 flex flex-col items-start gap-1"
                    onClick={() => runAutomation(automation)}
                    disabled={isRunning}
                  >
                    <div className="flex items-center gap-2 w-full">
                      {isRunning ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                      <span className="font-medium truncate flex-1 text-left">
                        {automation.name}
                      </span>
                      {isSystem && (
                        <Star className="h-3 w-3 text-amber-500 fill-amber-500" />
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {automation.actions.length} action{automation.actions.length !== 1 ? 's' : ''}
                    </span>
                  </Button>
                  
                  {/* Remove from personal quick actions button - only for non-system */}
                  {!isSystem && isUserQuickAction(automation.id) && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-background border shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleUserQuickAction(automation.id);
                      }}
                    >
                      <StarOff className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Add more quick actions */}
        {canAddUserQuickAction() && availableToAdd.length > 0 && (
          <div className="mt-4 pt-4 border-t">
            <p className="text-xs text-muted-foreground mb-2">Add to quick actions:</p>
            <div className="flex flex-wrap gap-2">
              {availableToAdd.slice(0, 4).map((automation) => (
                <Button
                  key={automation.id}
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={() => addUserQuickAction(automation.id)}
                >
                  <Plus className="h-3 w-3" />
                  {automation.name}
                </Button>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
