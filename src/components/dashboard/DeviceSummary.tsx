import { 
  Lightbulb, 
  Thermometer, 
  Shield, 
  Plug, 
  Cat,
  Wifi,
  WifiOff
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { mockDevices } from "@/lib/mockData";
import { DeviceCategory } from "@/lib/types";

interface CategorySummary {
  category: DeviceCategory;
  label: string;
  icon: typeof Lightbulb;
  total: number;
  online: number;
  active: number;
  colorClass: string;
  bgClass: string;
}

const categoryConfig: Record<DeviceCategory, { 
  label: string;
  icon: typeof Lightbulb;
  colorClass: string;
  bgClass: string;
}> = {
  lights: {
    label: "Lights",
    icon: Lightbulb,
    colorClass: "text-device-lights",
    bgClass: "bg-device-lights",
  },
  climate: {
    label: "Climate",
    icon: Thermometer,
    colorClass: "text-device-climate",
    bgClass: "bg-device-climate",
  },
  security: {
    label: "Security",
    icon: Shield,
    colorClass: "text-device-security",
    bgClass: "bg-device-security",
  },
  plugs: {
    label: "Plugs",
    icon: Plug,
    colorClass: "text-device-plugs",
    bgClass: "bg-device-plugs",
  },
  pet: {
    label: "Pet Care",
    icon: Cat,
    colorClass: "text-device-pet",
    bgClass: "bg-device-pet",
  },
};

export function DeviceSummary() {
  const summaries: CategorySummary[] = (Object.keys(categoryConfig) as DeviceCategory[]).map(category => {
    const devices = mockDevices.filter(d => d.category === category);
    const config = categoryConfig[category];
    
    return {
      category,
      label: config.label,
      icon: config.icon,
      total: devices.length,
      online: devices.filter(d => d.status === "online").length,
      active: devices.filter(d => {
        if (d.status === "offline") return false;
        if (category === "lights" || category === "plugs") return d.state.on as boolean;
        return true;
      }).length,
      colorClass: config.colorClass,
      bgClass: config.bgClass,
    };
  });

  const totalDevices = mockDevices.length;
  const totalOnline = mockDevices.filter(d => d.status === "online").length;

  return (
    <div className="space-y-4">
      {/* Overall Status */}
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="flex items-center justify-between p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary">
              <Wifi className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <p className="font-semibold text-foreground">{totalOnline} of {totalDevices} Online</p>
              <p className="text-sm text-muted-foreground">Devices connected</p>
            </div>
          </div>
          {totalOnline < totalDevices && (
            <div className="flex items-center gap-2 text-destructive">
              <WifiOff className="h-4 w-4" />
              <span className="text-sm">{totalDevices - totalOnline} offline</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Category Summaries */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {summaries.map((summary) => (
          <Card key={summary.category} className="border-2 border-transparent hover:border-border transition-colors">
            <CardContent className="p-4 text-center">
              <div className={cn(
                "mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl",
                summary.bgClass + "/10"
              )}>
                <summary.icon className={cn("h-5 w-5", summary.colorClass)} />
              </div>
              <p className="font-semibold text-foreground">{summary.total}</p>
              <p className="text-xs text-muted-foreground">{summary.label}</p>
              <p className={cn(
                "mt-1 text-xs font-medium",
                summary.active > 0 ? summary.colorClass : "text-muted-foreground"
              )}>
                {summary.active} active
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
