import { useState } from "react";
import { 
  Cat, 
  RefreshCw, 
  Moon, 
  Sun, 
  Lock, 
  Unlock, 
  Clock,
  AlertTriangle,
  CheckCircle,
  Loader2
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

interface LitterRobotDevice {
  id: string;
  externalId: string;
  name: string;
  room: string;
  state: {
    unitStatus?: string;
    litterLevel?: number;
    cycleCount?: number;
    nightLightActive?: boolean;
    panelLockActive?: boolean;
    sleepModeActive?: boolean;
    drawerFull?: boolean;
    waitTime?: number;
    serial?: string;
  };
}

interface LitterRobotCardProps {
  device: LitterRobotDevice;
  onCommand: (deviceId: string, command: string, value?: boolean) => Promise<void>;
}

const statusConfig: Record<string, { label: string; color: string; icon: typeof CheckCircle }> = {
  ready: { label: "Ready", color: "text-device-security", icon: CheckCircle },
  cycling: { label: "Cycling", color: "text-device-climate", icon: RefreshCw },
  drawer_full: { label: "Drawer Full", color: "text-destructive", icon: AlertTriangle },
  offline: { label: "Offline", color: "text-muted-foreground", icon: AlertTriangle },
  bonnet_removed: { label: "Bonnet Removed", color: "text-device-lights", icon: AlertTriangle },
  cat_sensor: { label: "Cat Detected", color: "text-device-pet", icon: Cat },
  paused: { label: "Paused", color: "text-muted-foreground", icon: Clock },
};

export function LitterRobotCard({ device, onCommand }: LitterRobotCardProps) {
  const [loadingCommand, setLoadingCommand] = useState<string | null>(null);
  const state = device.state;
  const status = statusConfig[state.unitStatus || 'ready'] || statusConfig.ready;
  const StatusIcon = status.icon;

  const handleCommand = async (command: string, value?: boolean) => {
    setLoadingCommand(command);
    try {
      await onCommand(device.externalId, command, value);
    } finally {
      setLoadingCommand(null);
    }
  };

  const litterPercent = state.litterLevel ?? 0;
  const isDrawerFull = state.drawerFull || litterPercent >= 100;

  return (
    <Card className="border-2 border-device-pet/20 bg-device-pet-muted">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-device-pet/10">
              <Cat className="h-6 w-6 text-device-pet" />
            </div>
            <div>
              <CardTitle className="text-lg">{device.name}</CardTitle>
              <p className="text-sm text-muted-foreground">{device.room}</p>
            </div>
          </div>
          <Badge 
            className={cn(
              "text-xs uppercase bg-platform-whisker text-white"
            )}
          >
            Whisker
          </Badge>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* Status */}
        <div className="flex items-center justify-between rounded-lg bg-card p-3">
          <div className="flex items-center gap-2">
            <StatusIcon className={cn("h-5 w-5", status.color, 
              state.unitStatus === 'cycling' && "animate-spin"
            )} />
            <span className={cn("font-medium", status.color)}>{status.label}</span>
          </div>
          <span className="text-sm text-muted-foreground">
            {state.cycleCount} cycles today
          </span>
        </div>

        {/* Litter Level */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Waste Drawer</span>
            <span className={cn(
              "font-medium",
              isDrawerFull ? "text-destructive" : "text-foreground"
            )}>
              {litterPercent}% full
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-muted">
            <div 
              className={cn(
                "h-full rounded-full transition-all",
                isDrawerFull ? "bg-destructive" : 
                  litterPercent > 75 ? "bg-device-lights" : "bg-device-pet"
              )}
              style={{ width: `${Math.min(litterPercent, 100)}%` }}
            />
          </div>
          {isDrawerFull && (
            <p className="text-xs text-destructive flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" />
              Drawer needs emptying
            </p>
          )}
        </div>

        {/* Quick Actions */}
        <div className="flex gap-2">
          <Button 
            className="flex-1 bg-device-pet hover:bg-device-pet/90"
            onClick={() => handleCommand('cycle')}
            disabled={loadingCommand !== null || state.unitStatus === 'cycling'}
          >
            {loadingCommand === 'cycle' ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <RefreshCw className={cn(
                "h-4 w-4 mr-2",
                state.unitStatus === 'cycling' && "animate-spin"
              )} />
            )}
            {state.unitStatus === 'cycling' ? 'Cycling...' : 'Start Cycle'}
          </Button>
        </div>

        {/* Settings Toggles */}
        <div className="grid grid-cols-3 gap-3">
          {/* Night Light */}
          <button
            className={cn(
              "flex flex-col items-center gap-1 rounded-lg border p-3 transition-colors",
              state.nightLightActive 
                ? "border-device-lights bg-device-lights/10" 
                : "border-border bg-muted/30 hover:bg-muted/50"
            )}
            onClick={() => handleCommand('nightLight', !state.nightLightActive)}
            disabled={loadingCommand !== null}
          >
            {loadingCommand === 'nightLight' ? (
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            ) : state.nightLightActive ? (
              <Sun className="h-5 w-5 text-device-lights" />
            ) : (
              <Moon className="h-5 w-5 text-muted-foreground" />
            )}
            <span className="text-xs font-medium">Light</span>
          </button>

          {/* Panel Lock */}
          <button
            className={cn(
              "flex flex-col items-center gap-1 rounded-lg border p-3 transition-colors",
              state.panelLockActive 
                ? "border-device-security bg-device-security/10" 
                : "border-border bg-muted/30 hover:bg-muted/50"
            )}
            onClick={() => handleCommand('panelLock', !state.panelLockActive)}
            disabled={loadingCommand !== null}
          >
            {loadingCommand === 'panelLock' ? (
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            ) : state.panelLockActive ? (
              <Lock className="h-5 w-5 text-device-security" />
            ) : (
              <Unlock className="h-5 w-5 text-muted-foreground" />
            )}
            <span className="text-xs font-medium">Lock</span>
          </button>

          {/* Sleep Mode */}
          <button
            className={cn(
              "flex flex-col items-center gap-1 rounded-lg border p-3 transition-colors",
              state.sleepModeActive 
                ? "border-primary bg-primary/10" 
                : "border-border bg-muted/30 hover:bg-muted/50"
            )}
            onClick={() => handleCommand('sleepMode', !state.sleepModeActive)}
            disabled={loadingCommand !== null}
          >
            {loadingCommand === 'sleepMode' ? (
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            ) : (
              <Moon className={cn(
                "h-5 w-5",
                state.sleepModeActive ? "text-primary" : "text-muted-foreground"
              )} />
            )}
            <span className="text-xs font-medium">Sleep</span>
          </button>
        </div>

        {/* Wait Time */}
        {state.waitTime !== undefined && (
          <div className="flex items-center justify-between text-sm text-muted-foreground rounded-lg bg-muted/30 p-2">
            <span className="flex items-center gap-1">
              <Clock className="h-4 w-4" />
              Wait Time
            </span>
            <span className="font-medium text-foreground">{state.waitTime} min</span>
          </div>
        )}

        {/* Serial */}
        {state.serial && (
          <p className="text-xs text-muted-foreground text-center">
            Serial: {state.serial}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
