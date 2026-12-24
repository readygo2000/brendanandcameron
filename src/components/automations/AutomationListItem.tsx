import { useState, useEffect } from "react";
import { Clock, Zap, Play, Star, Edit, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Automation } from "@/hooks/useAutomations";
import { useShortcuts } from "@/hooks/useShortcuts";
import { supabase } from "@/integrations/supabase/client";
import { ActionsTooltip } from "./ActionsTooltip";

interface Device {
  id: string;
  name: string;
  device_type: string | null;
}

interface AutomationListItemProps {
  automation: Automation;
  isAdmin: boolean;
  onEdit: (automation: Automation) => void;
  onDelete: (id: string) => void;
  onToggle: (id: string, enabled: boolean) => void;
  onExpand: () => void;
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

export function AutomationListItem({ 
  automation, 
  isAdmin, 
  onEdit, 
  onDelete, 
  onToggle,
  onExpand
}: AutomationListItemProps) {
  const [devices, setDevices] = useState<Device[]>([]);

  const { 
    isAutomationShortcut, 
    addAutomationShortcut, 
    removeShortcut, 
    getAutomationShortcutId,
    canAddMore 
  } = useShortcuts();

  // Fetch devices for tooltip
  useEffect(() => {
    supabase
      .from('devices')
      .select('id, name, device_type')
      .then(({ data, error }) => {
        if (!error && data) {
          setDevices(data);
        }
      });
  }, []);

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

  return (
    <div 
      className={cn(
        "flex items-center gap-2 sm:gap-3 p-2 sm:p-3 border rounded-lg bg-card hover:bg-accent/50 transition-colors cursor-pointer",
        !automation.enabled && "opacity-60"
      )}
      onClick={onExpand}
    >
      {/* Icon */}
      <div className={cn(
        "flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg",
        automation.enabled 
          ? "bg-primary/10 text-primary" 
          : "bg-muted text-muted-foreground"
      )}>
        {automation.trigger_type === 'manual' ? (
          <Play className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        ) : (
          <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        )}
      </div>
      
      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <h3 className="font-medium text-xs sm:text-sm text-foreground truncate">{automation.name}</h3>
          <Badge variant={automation.trigger_type === 'manual' ? 'default' : 'secondary'} className="text-[9px] sm:text-[10px] shrink-0 hidden sm:inline-flex">
            {automation.trigger_type === 'manual' ? 'Manual' : 'Scheduled'}
          </Badge>
        </div>
        <div className="text-[10px] sm:text-xs text-muted-foreground" onClick={(e) => e.stopPropagation()}>
          {automation.trigger_type === 'scheduled' 
            ? `${formatTime(automation.schedule_time)} • ${formatScheduleDays(automation.schedule_days)}`
            : <ActionsTooltip actions={automation.actions} devices={devices} />
          }
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-0.5 sm:gap-1" onClick={(e) => e.stopPropagation()}>
        {/* Shortcut toggle for manual automations */}
        {automation.trigger_type === 'manual' && (
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 sm:h-7 sm:w-7"
            onClick={toggleShortcut}
            disabled={!isAutomationShortcut(automation.id) && !canAddMore()}
          >
            {isAutomationShortcut(automation.id) ? (
              <Star className="h-3 w-3 text-primary fill-primary" />
            ) : (
              <Star className="h-3 w-3 text-muted-foreground" />
            )}
          </Button>
        )}
        {isAdmin && (
          <>
            <Button 
              variant="ghost" 
              size="icon"
              className="h-6 w-6 sm:h-7 sm:w-7"
              onClick={() => onEdit(automation)}
            >
              <Edit className="h-3 w-3 text-muted-foreground" />
            </Button>
            <Button 
              variant="ghost" 
              size="icon"
              className="h-6 w-6 sm:h-7 sm:w-7"
              onClick={() => onDelete(automation.id)}
            >
              <Trash2 className="h-3 w-3 text-destructive" />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
