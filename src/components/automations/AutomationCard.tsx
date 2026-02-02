import { useState, useEffect } from "react";
import { Clock, Zap, ChevronDown, Star, Edit, Trash2, Play } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { Automation } from "@/hooks/useAutomations";
import { useShortcuts } from "@/hooks/useShortcuts";
import { supabase } from "@/integrations/supabase/client";

interface Device {
  id: string;
  name: string;
  device_type: string | null;
  room: string | null;
}

interface AutomationCardProps {
  automation: Automation;
  isAdmin: boolean;
  onEdit: (automation: Automation) => void;
  onDelete: (id: string) => void;
  onToggle: (id: string, enabled: boolean) => void;
}

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const formatScheduleDays = (days: number[]): string => {
  if (days.length === 7) return 'Every day';
  if (days.length === 5 && !days.includes(0) && !days.includes(6)) return 'Weekdays';
  if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekends';
  return days.map(d => DAYS_OF_WEEK[d]).join(', ');
};

const formatTime = (time: string): string => {
  const [hours, minutes] = time.split(':');
  const h = parseInt(hours, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${minutes} ${ampm}`;
};

const getActionLabel = (actionType: string, deviceType: string | null): string => {
  switch (deviceType) {
    case 'Light-Dimmable':
      if (actionType === 'on') return 'Turn On (100%)';
      if (actionType === 'off') return 'Turn Off';
      if (['25', '50', '75', '100'].includes(actionType)) return `${actionType}% Brightness`;
      break;
    case 'Garage Door':
      if (actionType === 'open') return 'Open';
      if (actionType === 'close') return 'Close';
      break;
    case 'Litter Box':
      if (actionType === 'run') return 'Run Litter Box';
      break;
  }
  // Default labels
  if (actionType === 'on') return 'Turn On';
  if (actionType === 'off') return 'Turn Off';
  return actionType;
};

export function AutomationCard({ 
  automation, 
  isAdmin, 
  onEdit, 
  onDelete, 
  onToggle 
}: AutomationCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [devices, setDevices] = useState<Device[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);

  const { 
    isAutomationShortcut, 
    addAutomationShortcut, 
    removeShortcut, 
    getAutomationShortcutId,
    canAddMore 
  } = useShortcuts();

  const toggleShortcut = async () => {
    if (isAutomationShortcut(automation.id)) {
      const shortcutId = getAutomationShortcutId(automation.id);
      if (shortcutId) {
        await removeShortcut(shortcutId);
      }
    } else {
      await addAutomationShortcut(automation.id);
    }
  };

  // Fetch devices when expanded for the first time
  useEffect(() => {
    if (isOpen && devices.length === 0 && !loadingDevices) {
      setLoadingDevices(true);
      supabase
        .from('devices')
        .select('id, name, device_type, room')
        .then(({ data, error }) => {
          if (!error && data) {
            setDevices(data);
          }
          setLoadingDevices(false);
        });
    }
  }, [isOpen, devices.length, loadingDevices]);

  const getDeviceById = (deviceId: string) => devices.find(d => d.id === deviceId);

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <Card className={cn(
        "transition-all hover:shadow-md",
        !automation.enabled && "opacity-60"
      )}>
        <CollapsibleTrigger asChild>
          <CardContent className="flex items-center gap-4 p-4 cursor-pointer">
            {/* Status Indicator */}
            <div className={cn(
              "flex h-12 w-12 items-center justify-center rounded-xl shrink-0",
              automation.enabled 
                ? "bg-primary/10 text-primary" 
                : "bg-muted text-muted-foreground"
            )}>
              {automation.trigger_type === 'manual' ? (
                <Play className="h-6 w-6" />
              ) : (
                <Clock className="h-6 w-6" />
              )}
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-foreground">{automation.name}</h3>
                <Badge variant={automation.trigger_type === 'manual' ? 'default' : 'secondary'} className="text-xs">
                  {automation.trigger_type === 'manual' ? 'Manual' : 'Scheduled'}
                </Badge>
                <Badge variant="outline" className="text-xs">
                  {automation.actions.length} action{automation.actions.length !== 1 ? 's' : ''}
                </Badge>
                {automation.default_for_new_users && (
                  <Badge variant="secondary" className="text-xs gap-1">
                    <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                    Default
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground truncate">
                {automation.trigger_type === 'scheduled' 
                  ? `${formatTime(automation.schedule_time)} • ${formatScheduleDays(automation.schedule_days)}`
                  : 'Run manually or via quick action'}
              </p>
            </div>

            {/* Expand Icon */}
            <ChevronDown className={cn(
              "h-5 w-5 text-muted-foreground transition-transform shrink-0",
              isOpen && "rotate-180"
            )} />

            {/* Controls - stop propagation so clicks don't toggle expansion */}
            <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
              {/* Shortcut toggle for manual automations */}
              {automation.trigger_type === 'manual' && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={toggleShortcut}
                  disabled={!isAutomationShortcut(automation.id) && !canAddMore()}
                  title={isAutomationShortcut(automation.id) ? "Remove from shortcuts" : "Add to shortcuts"}
                >
                  {isAutomationShortcut(automation.id) ? (
                    <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                  ) : (
                    <Star className="h-4 w-4 text-muted-foreground" />
                  )}
                </Button>
              )}
              {isAdmin && (
                <>
                  <Switch
                    checked={automation.enabled}
                    onCheckedChange={(checked) => onToggle(automation.id, checked)}
                  />
                  <Button 
                    variant="ghost" 
                    size="icon"
                    onClick={() => onEdit(automation)}
                  >
                    <Edit className="h-4 w-4 text-muted-foreground" />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="icon"
                    onClick={() => onDelete(automation.id)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </>
              )}
            </div>
          </CardContent>
        </CollapsibleTrigger>

        <CollapsibleContent>
          <div className="border-t px-4 py-4 bg-muted/30">
            {/* Trigger Details */}
            <div className="mb-4">
              <h4 className="text-sm font-medium text-foreground mb-2">Trigger</h4>
              <div className="text-sm text-muted-foreground">
                {automation.trigger_type === 'scheduled' ? (
                  <div className="space-y-1">
                    <p>
                      <span className="font-medium text-foreground">Time:</span> {formatTime(automation.schedule_time)}
                    </p>
                    <p>
                      <span className="font-medium text-foreground">Days:</span> {formatScheduleDays(automation.schedule_days)}
                    </p>
                  </div>
                ) : (
                  <p>
                    {automation.default_for_new_users 
                      ? 'Default shortcut for new/reactivated users'
                      : 'Manual trigger - users can add to their shortcuts'}
                  </p>
                )}
              </div>
            </div>

            {/* Actions List */}
            <div>
              <h4 className="text-sm font-medium text-foreground mb-2">Actions</h4>
              {loadingDevices ? (
                <p className="text-sm text-muted-foreground">Loading devices...</p>
              ) : (
                <div className="space-y-2">
                  {automation.actions.map((action, index) => {
                    const device = getDeviceById(action.deviceId);
                    return (
                      <div 
                        key={index}
                        className="flex items-center gap-3 p-3 rounded-lg bg-background border"
                      >
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                          <Zap className="h-4 w-4 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-foreground text-sm">
                            {device?.name || 'Unknown Device'}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {device?.room && `${device.room} • `}
                            {getActionLabel(action.actionType, device?.device_type || null)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
