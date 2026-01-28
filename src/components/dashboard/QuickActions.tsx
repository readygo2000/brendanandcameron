import { 
  Moon, 
  Home, 
  Lightbulb, 
  LightbulbOff, 
  Lock, 
  Thermometer,
  RefreshCw
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface QuickAction {
  id: string;
  label: string;
  icon: typeof Moon;
  color: string;
  bgColor: string;
}

const quickActions: QuickAction[] = [
  {
    id: "all-lights-off",
    label: "All Lights Off",
    icon: LightbulbOff,
    color: "text-device-lights",
    bgColor: "bg-device-lights/10 hover:bg-device-lights/20",
  },
  {
    id: "away-mode",
    label: "Away Mode",
    icon: Lock,
    color: "text-device-security",
    bgColor: "bg-device-security/10 hover:bg-device-security/20",
  },
  {
    id: "night-mode",
    label: "Night Mode",
    icon: Moon,
    color: "text-primary",
    bgColor: "bg-primary/10 hover:bg-primary/20",
  },
  {
    id: "home-mode",
    label: "I'm Home",
    icon: Home,
    color: "text-device-climate",
    bgColor: "bg-device-climate/10 hover:bg-device-climate/20",
  },
  {
    id: "cycle-litter",
    label: "Cycle LitterRobot",
    icon: RefreshCw,
    color: "text-device-pet",
    bgColor: "bg-device-pet/10 hover:bg-device-pet/20",
  },
];

interface QuickActionsProps {
  onAction?: (actionId: string) => void;
}

export function QuickActions({ onAction }: QuickActionsProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
      {quickActions.map((action) => (
        <Button
          key={action.id}
          variant="outline"
          className={cn(
            "h-auto flex-col gap-2 py-4 border-2 transition-all",
            action.bgColor
          )}
          onClick={() => onAction?.(action.id)}
        >
          <action.icon className={cn("h-6 w-6", action.color)} />
          <span className="text-xs font-medium text-foreground">{action.label}</span>
        </Button>
      ))}
    </div>
  );
}
