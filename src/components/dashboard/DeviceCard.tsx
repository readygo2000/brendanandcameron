import { 
  Lightbulb, 
  Thermometer, 
  Shield, 
  Plug, 
  Cat,
  Power,
  Lock,
  Unlock,
  Sun,
  Moon
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { DeviceCategory } from "@/lib/types";
import { MockDevice } from "@/lib/mockData";

interface DeviceCardProps {
  device: MockDevice;
  onToggle?: (deviceId: string, newState: boolean) => void;
}

const categoryConfig: Record<DeviceCategory, {
  icon: typeof Lightbulb;
  colorClass: string;
  bgClass: string;
}> = {
  lights: {
    icon: Lightbulb,
    colorClass: "text-device-lights-foreground",
    bgClass: "bg-device-lights-muted border-3 border-device-lights shadow-[4px_4px_0px_hsl(var(--device-lights))]",
  },
  climate: {
    icon: Thermometer,
    colorClass: "text-device-climate",
    bgClass: "bg-device-climate-muted border-3 border-device-climate shadow-[4px_4px_0px_hsl(var(--device-climate))]",
  },
  security: {
    icon: Shield,
    colorClass: "text-device-security",
    bgClass: "bg-device-security-muted border-3 border-device-security shadow-[4px_4px_0px_hsl(var(--device-security))]",
  },
  plugs: {
    icon: Plug,
    colorClass: "text-device-plugs",
    bgClass: "bg-device-plugs-muted border-3 border-device-plugs shadow-[4px_4px_0px_hsl(var(--device-plugs))]",
  },
  pet: {
    icon: Cat,
    colorClass: "text-device-pet",
    bgClass: "bg-device-pet-muted border-3 border-device-pet shadow-[4px_4px_0px_hsl(var(--device-pet))]",
  },
};

const platformColors = {
  smartthings: "bg-platform-smartthings",
  whisker: "bg-platform-whisker",
};

export function DeviceCard({ device, onToggle }: DeviceCardProps) {
  const config = categoryConfig[device.category];
  const Icon = config.icon;

  const isOn = getDeviceOnState(device);
  const statusText = getDeviceStatusText(device);

  return (
    <Card className={cn(
      "transition-all duration-200 hover:translate-x-1 hover:translate-y-1 hover:shadow-none",
      config.bgClass,
      device.status === "offline" && "opacity-60"
    )}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={cn(
              "flex h-10 w-10 items-center justify-center rounded-xl",
              isOn ? "bg-card shadow-sm" : "bg-muted/50"
            )}>
              <Icon className={cn(
                "h-5 w-5 transition-colors",
                isOn ? config.colorClass : "text-muted-foreground"
              )} />
            </div>
            <div>
              <h3 className="font-medium text-foreground">{device.name}</h3>
              <p className="text-sm text-muted-foreground">{device.room}</p>
            </div>
          </div>
          
          {/* Platform Badge */}
          <Badge 
            variant="secondary" 
            className={cn(
              "text-[10px] uppercase text-white",
              platformColors[device.platform]
            )}
          >
            {device.platform === "smartthings" ? "ST" : "WK"}
          </Badge>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {device.status === "offline" ? (
              <Badge variant="outline" className="text-destructive border-destructive/30">
                Offline
              </Badge>
            ) : (
              <span className="text-sm font-medium text-muted-foreground">
                {statusText}
              </span>
            )}
          </div>

          {hasToggle(device) && (
            <Switch
              checked={isOn}
              onCheckedChange={(checked) => onToggle?.(device.id, checked)}
              disabled={device.status === "offline"}
            />
          )}
        </div>

        {/* Additional Info */}
        {device.category === "pet" && device.state.litterLevel !== undefined && (
          <div className="mt-3 flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <div 
                className="h-full rounded-full bg-device-pet transition-all"
                style={{ width: `${device.state.litterLevel as number}%` }}
              />
            </div>
            <span className="text-xs text-muted-foreground">
              {device.state.litterLevel as number}% full
            </span>
          </div>
        )}

        {device.category === "climate" && device.state.temperature !== undefined && (
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Current</span>
            <span className="font-semibold text-device-climate">
              {device.state.temperature as number}°F
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function getDeviceOnState(device: MockDevice): boolean {
  switch (device.category) {
    case "lights":
    case "plugs":
      return device.state.on as boolean;
    case "security":
      return device.state.locked as boolean ?? !(device.state.open as boolean);
    case "climate":
      return true; // Always "on"
    case "pet":
      return device.state.unitStatus === "ready";
    default:
      return false;
  }
}

function getDeviceStatusText(device: MockDevice): string {
  switch (device.category) {
    case "lights":
      return device.state.on 
        ? `${device.state.brightness}% brightness` 
        : "Off";
    case "plugs":
      return device.state.on 
        ? `${device.state.power ?? 0}W` 
        : "Off";
    case "security":
      if (device.state.locked !== undefined) {
        return device.state.locked ? "Locked" : "Unlocked";
      }
      if (device.state.open !== undefined) {
        return device.state.open ? "Open" : "Closed";
      }
      return device.state.motion ? "Motion detected" : "No motion";
    case "climate":
      return `Target: ${device.state.targetTemp}°F`;
    case "pet":
      return device.state.unitStatus as string;
    default:
      return "";
  }
}

function hasToggle(device: MockDevice): boolean {
  return ["lights", "plugs"].includes(device.category);
}
