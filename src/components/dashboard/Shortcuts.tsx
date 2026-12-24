import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Zap, Power, X, Loader2, Layers } from "lucide-react";
import { useShortcuts } from "@/hooks/useShortcuts";
import { Automation } from "@/hooks/useAutomations";
import { useToast } from "@/hooks/use-toast";
import { getWebhookUrlForAction } from "@/lib/deviceWebhooks";
import { isRestrictedRoom } from "@/lib/deviceRestrictions";
import { DashboardSection } from "./DashboardSection";
import { ActionsTooltip } from "@/components/automations/ActionsTooltip";
import { cn } from "@/lib/utils";

interface Device {
  id: string;
  name: string;
  room?: string | null;
  state: Record<string, unknown>;
  device_type?: string | null;
}

interface ShortcutsProps {
  devices: Device[];
  onTriggerAction: (deviceId: string, actionType: string, webhookUrl: string) => Promise<void>;
  manualAutomations: Automation[];
  previewOnly?: boolean;
  isAdmin?: boolean;
  showReorderControls?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
}

const getActionLabel = (actionType: string): string => {
  const labels: Record<string, string> = {
    'on': 'Turn On',
    'off': 'Turn Off',
    'open': 'Open',
    'close': 'Close',
    'run': 'Run',
    '25': '25%',
    '50': '50%',
    '75': '75%',
    '100': '100%',
  };
  return labels[actionType] || actionType;
};

export function Shortcuts({ 
  devices, 
  onTriggerAction, 
  manualAutomations,
  previewOnly = false,
  isAdmin = false,
  showReorderControls,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
}: ShortcutsProps) {
  const { 
    shortcuts, 
    removeShortcut,
    MAX_SHORTCUTS,
  } = useShortcuts();
  const { toast } = useToast();
  const [runningShortcut, setRunningShortcut] = useState<string | null>(null);

  const getWebhookForAction = (deviceId: string, actionType: string): string => {
    const device = devices.find(d => d.id === deviceId);
    if (!device) return '';
    return getWebhookUrlForAction(device.state, actionType);
  };

  const runAutomationShortcut = async (automation: Automation, shortcutId: string) => {
    if (previewOnly) {
      toast({
        title: "Preview Only",
        description: "You can view but not run automations in preview mode",
        variant: "destructive",
      });
      return;
    }

    setRunningShortcut(shortcutId);
    try {
      const skippedDevices: string[] = [];
      let executedCount = 0;

      for (const action of automation.actions) {
        const device = devices.find(d => d.id === action.deviceId);
        
        // Check if this device is in a restricted room for non-admins
        if (!isAdmin && device && isRestrictedRoom(device.room)) {
          skippedDevices.push(device.name);
          continue;
        }

        const webhookUrl = getWebhookForAction(action.deviceId, action.actionType);
        if (webhookUrl) {
          await onTriggerAction(action.deviceId, action.actionType, webhookUrl);
          executedCount++;
        }
      }

      // Show appropriate feedback based on what happened
      if (skippedDevices.length > 0 && executedCount > 0) {
        toast({
          title: "Shortcut Partially Complete",
          description: `"${automation.name}" executed. Skipped restricted devices: ${skippedDevices.join(", ")}`,
        });
      } else if (skippedDevices.length > 0 && executedCount === 0) {
        toast({
          title: "Shortcut Not Executed",
          description: `All devices in "${automation.name}" are in restricted locations`,
          variant: "destructive",
        });
      } else {
        toast({
          title: "Shortcut Complete",
          description: `"${automation.name}" has been executed`,
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to run shortcut",
        variant: "destructive",
      });
    } finally {
      setRunningShortcut(null);
    }
  };

  const runDeviceActionShortcut = async (shortcutId: string, deviceId: string, actionType: string, deviceName: string, deviceRoom?: string | null) => {
    if (previewOnly) {
      toast({
        title: "Preview Only",
        description: "You can view but not control devices in preview mode",
        variant: "destructive",
      });
      return;
    }

    // Check if device is in a restricted room and user is not admin
    if (!isAdmin && isRestrictedRoom(deviceRoom)) {
      toast({
        title: "Access Restricted",
        description: "You don't have permission to control this device",
        variant: "destructive",
      });
      return;
    }

    setRunningShortcut(shortcutId);
    try {
      const webhookUrl = getWebhookForAction(deviceId, actionType);
      if (webhookUrl) {
        await onTriggerAction(deviceId, actionType, webhookUrl);
        toast({
          title: "Shortcut Complete",
          description: `${deviceName}: ${getActionLabel(actionType)}`,
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to run shortcut",
        variant: "destructive",
      });
    } finally {
      setRunningShortcut(null);
    }
  };

  if (shortcuts.length === 0) {
    return (
      <DashboardSection
        title="Shortcuts"
        icon={Zap}
        showDragHandle={showReorderControls}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
      >
        <p className="text-sm text-muted-foreground text-center py-4">
          No shortcuts yet. Favorite actions from Recent Actions or manual automations to add them here.
        </p>
      </DashboardSection>
    );
  }

  return (
    <DashboardSection
      title="Shortcuts"
      icon={Zap}
      showDragHandle={showReorderControls}
      onMoveUp={onMoveUp}
      onMoveDown={onMoveDown}
      canMoveUp={canMoveUp}
      canMoveDown={canMoveDown}
    >
      <div className="grid gap-2 grid-cols-2 lg:grid-cols-4">
        {shortcuts.map((shortcut) => {
          const isRunning = runningShortcut === shortcut.id;
          
          if (shortcut.shortcut_type === 'automation' && shortcut.automation) {
            const hasMultipleActions = shortcut.automation.actions.length > 1;
            
            return (
              <div key={shortcut.id} className="relative group">
                <Button
                  variant="outline"
                  className={cn(
                    "w-full h-auto py-2 px-2 sm:py-3 sm:px-4 flex flex-col items-start gap-0.5 sm:gap-1",
                    "border-l-4 border-l-primary bg-primary/5 hover:bg-primary/10"
                  )}
                  onClick={() => runAutomationShortcut(shortcut.automation!, shortcut.id)}
                  disabled={isRunning}
                >
                  <div className="flex items-center gap-1.5 sm:gap-2 w-full">
                    <div className="flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded bg-primary/20 shrink-0">
                      {isRunning ? (
                        <Loader2 className="h-3 w-3 animate-spin text-primary" />
                      ) : (
                        <Layers className="h-3 w-3 text-primary" />
                      )}
                    </div>
                    <span className="font-medium text-xs sm:text-sm truncate flex-1 text-left leading-tight">
                      {shortcut.automation.name}
                    </span>
                  </div>
                  {hasMultipleActions && (
                    <div onClick={(e) => e.stopPropagation()}>
                      <ActionsTooltip 
                        actions={shortcut.automation.actions} 
                        devices={devices}
                      />
                    </div>
                  )}
                </Button>
                
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute -top-2 -right-2 h-5 w-5 sm:h-6 sm:w-6 rounded-full bg-background border shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeShortcut(shortcut.id);
                  }}
                >
                  <X className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                </Button>
              </div>
            );
          }
          
          if (shortcut.shortcut_type === 'device_action' && shortcut.device && shortcut.action_type) {
            return (
              <div key={shortcut.id} className="relative group">
                <Button
                  variant="outline"
                  className={cn(
                    "w-full h-auto py-2 px-2 sm:py-3 sm:px-4 flex flex-col items-start gap-0.5 sm:gap-1",
                    "border-l-4 border-l-secondary bg-secondary/5 hover:bg-secondary/10"
                  )}
                  onClick={() => runDeviceActionShortcut(
                    shortcut.id,
                    shortcut.device_id!,
                    shortcut.action_type!,
                    shortcut.device!.name,
                    shortcut.device!.room
                  )}
                  disabled={isRunning}
                >
                  <div className="flex items-center gap-1.5 sm:gap-2 w-full">
                    <div className="flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded bg-secondary/20 shrink-0">
                      {isRunning ? (
                        <Loader2 className="h-3 w-3 animate-spin text-secondary" />
                      ) : (
                        <Power className="h-3 w-3 text-secondary" />
                      )}
                    </div>
                    <div className="flex flex-col items-start min-w-0 flex-1">
                      <span className="font-medium text-xs sm:text-sm truncate w-full text-left leading-tight">
                        {shortcut.device.name}
                      </span>
                      <span className="text-[10px] sm:text-xs text-muted-foreground">
                        {getActionLabel(shortcut.action_type)}
                      </span>
                    </div>
                  </div>
                </Button>
                
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute -top-2 -right-2 h-5 w-5 sm:h-6 sm:w-6 rounded-full bg-background border shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeShortcut(shortcut.id);
                  }}
                >
                  <X className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                </Button>
              </div>
            );
          }
          
          return null;
        })}
      </div>
    </DashboardSection>
  );
}
