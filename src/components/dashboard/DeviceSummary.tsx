import { useState, useEffect } from "react";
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
import { supabase } from "@/integrations/supabase/client";

interface CategorySummary {
  category: string;
  label: string;
  icon: typeof Lightbulb;
  total: number;
  colorClass: string;
  bgClass: string;
}

const typeConfig: Record<string, { 
  label: string;
  icon: typeof Lightbulb;
  colorClass: string;
  bgClass: string;
}> = {
  "Light-Dimmable": {
    label: "Lights",
    icon: Lightbulb,
    colorClass: "text-device-lights",
    bgClass: "bg-device-lights",
  },
  "Light-On/Off": {
    label: "Lights",
    icon: Lightbulb,
    colorClass: "text-device-lights",
    bgClass: "bg-device-lights",
  },
  "Switch": {
    label: "Switches",
    icon: Plug,
    colorClass: "text-device-plugs",
    bgClass: "bg-device-plugs",
  },
  "Garage Door": {
    label: "Garage",
    icon: Shield,
    colorClass: "text-device-security",
    bgClass: "bg-device-security",
  },
  "Litter Box": {
    label: "Pet Care",
    icon: Cat,
    colorClass: "text-device-pet",
    bgClass: "bg-device-pet",
  },
};

export function DeviceSummary() {
  const [deviceCounts, setDeviceCounts] = useState<Record<string, number>>({});
  const [totalDevices, setTotalDevices] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDeviceCounts();
  }, []);

  const fetchDeviceCounts = async () => {
    try {
      const { data, error } = await supabase
        .from('devices')
        .select('device_type');

      if (error) throw error;

      const counts: Record<string, number> = {};
      (data || []).forEach(device => {
        const type = device.device_type || 'Unknown';
        counts[type] = (counts[type] || 0) + 1;
      });

      setDeviceCounts(counts);
      setTotalDevices(data?.length || 0);
    } catch (error) {
      console.error('Error fetching device counts:', error);
    } finally {
      setLoading(false);
    }
  };

  // Group counts by display label
  const groupedSummaries: CategorySummary[] = [];
  const labelCounts: Record<string, { total: number; config: typeof typeConfig[string] }> = {};

  Object.entries(deviceCounts).forEach(([type, count]) => {
    const config = typeConfig[type] || {
      label: type,
      icon: Plug,
      colorClass: "text-muted-foreground",
      bgClass: "bg-muted",
    };
    
    if (!labelCounts[config.label]) {
      labelCounts[config.label] = { total: 0, config };
    }
    labelCounts[config.label].total += count;
  });

  Object.entries(labelCounts).forEach(([label, { total, config }]) => {
    groupedSummaries.push({
      category: label,
      label,
      icon: config.icon,
      total,
      colorClass: config.colorClass,
      bgClass: config.bgClass,
    });
  });

  if (loading) {
    return (
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="flex items-center justify-center p-6">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </CardContent>
      </Card>
    );
  }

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
              <p className="font-semibold text-foreground">{totalDevices} Device{totalDevices !== 1 ? 's' : ''}</p>
              <p className="text-sm text-muted-foreground">Configured in your home</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Category Summaries */}
      {groupedSummaries.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {groupedSummaries.map((summary) => (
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
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
