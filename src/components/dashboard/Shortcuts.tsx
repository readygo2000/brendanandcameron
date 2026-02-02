import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Zap, Play, X, Loader2, Info } from "lucide-react";
import { useShortcuts } from "@/hooks/useShortcuts";
import { Automation } from "@/hooks/useAutomations";
import { useToast } from "@/hooks/use-toast";
import { getWebhookUrlForAction } from "@/lib/deviceWebhooks";
import { DashboardSection } from "./DashboardSection";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface Device {
  id: string;
  name: string;
  state: Record<string, unknown>;
}

interface ShortcutsProps {
  devices: Device[];
  onTriggerAction: (deviceId: string, actionType: string, webhookUrl: string) => Promise<void>;
  manualAutomations: Automation[];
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

const getDeviceName = (deviceId: string, devices: Device[]): string => {
  const device = devices.find(d => d.id === deviceId);
  return device?.name || 'Unknown Device';
};

interface ActionsTooltipProps {
  actions: { deviceId: string; actionType: string }[];
  devices: Device[];
  actionCount: number;
}

function ActionsTooltip({ actions, devices, actionCount }: ActionsTooltipProps) {
  return (
    <TooltipProvider>
      <Tooltip delayDuration={200}>
        <TooltipTrigger asChild>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground cursor-help hover:text-foreground transition-colors border-b border-dashed border-muted-foreground/50 hover:border-foreground/50">
            {actionCount} action{actionCount !== 1 ? 's' : ''}
            <Info className="h-3 w-3" />
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-xs">
          <div className="space-y-1">
            <p className="font-medium text-xs mb-1.5">Actions in this shortcut:</p>
            {actions.map((action, idx) => (
              <div key={idx} className="text-xs flex items-center gap-1.5">
                <span className="text-muted-foreground">{idx + 1}.</span>
                <span>{getDeviceName(action.deviceId, devices)}</span>
                <span className="text-muted-foreground">→</span>
                <span className="font-medium">{getActionLabel(action.actionType)}</span>
              </div>
            ))}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function Shortcuts({ 
  devices, 
  onTriggerAction, 
  manualAutomations,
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
    setRunningShortcut(shortcutId);
    try {
      for (const action of automation.actions) {
        const webhookUrl = getWebhookForAction(action.deviceId, action.actionType);
        if (webhookUrl) {
          await onTriggerAction(action.deviceId, action.actionType, webhookUrl);
        }
      }
      toast({
        title: "Shortcut Complete",
        description: `"${automation.name}" has been executed`,
      });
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

  const runDeviceActionShortcut = async (shortcutId: string, deviceId: string, actionType: string, deviceName: string) => {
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
        badge={
          <Badge variant="secondary" className="text-xs">
            {shortcuts.length}/{MAX_SHORTCUTS}
          </Badge>
        }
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
      badge={
        <Badge variant="secondary" className="text-xs">
          {shortcuts.length}/{MAX_SHORTCUTS}
        </Badge>
      }
      showDragHandle={showReorderControls}
      onMoveUp={onMoveUp}
      onMoveDown={onMoveDown}
      canMoveUp={canMoveUp}
      canMoveDown={canMoveDown}
    >
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {shortcuts.map((shortcut) => {
          const isRunning = runningShortcut === shortcut.id;
          
          if (shortcut.shortcut_type === 'automation' && shortcut.automation) {
            const hasMultipleActions = shortcut.automation.actions.length > 1;
            
            return (
              <div key={shortcut.id} className="relative group">
                <Button
                  variant="outline"
                  className="w-full h-auto py-3 px-4 flex flex-col items-start gap-1"
                  onClick={() => runAutomationShortcut(shortcut.automation!, shortcut.id)}
                  disabled={isRunning}
                >
                  <div className="flex items-center gap-2 w-full">
                    {isRunning ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    <span className="font-medium truncate flex-1 text-left">
                      {shortcut.automation.name}
                    </span>
                  </div>
                  {hasMultipleActions ? (
                    <div onClick={(e) => e.stopPropagation()}>
                      <ActionsTooltip 
                        actions={shortcut.automation.actions} 
                        devices={devices}
                        actionCount={shortcut.automation.actions.length}
                      />
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {shortcut.automation.actions.length} action
                    </span>
                  )}
                </Button>
                
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-background border shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeShortcut(shortcut.id);
                  }}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            );
          }
          
          if (shortcut.shortcut_type === 'device_action' && shortcut.device && shortcut.action_type) {
            return (
              <div key={shortcut.id} className="relative group">
                <Button
                  variant="outline"
                  className="w-full h-auto py-3 px-4 flex flex-col items-start gap-1"
                  onClick={() => runDeviceActionShortcut(
                    shortcut.id,
                    shortcut.device_id!,
                    shortcut.action_type!,
                    shortcut.device!.name
                  )}
                  disabled={isRunning}
                >
                  <div className="flex items-center gap-2 w-full">
                    {isRunning ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    <span className="font-medium truncate flex-1 text-left">
                      {shortcut.device.name}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {getActionLabel(shortcut.action_type)}
                  </span>
                </Button>
                
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-background border shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeShortcut(shortcut.id);
                  }}
                >
                  <X className="h-3 w-3" />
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
