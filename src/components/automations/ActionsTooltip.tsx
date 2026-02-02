import { Info } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface Device {
  id: string;
  name: string;
  device_type?: string | null;
}

interface Action {
  deviceId: string;
  actionType: string;
}

interface ActionsTooltipProps {
  actions: Action[];
  devices: Device[];
  className?: string;
}

const getActionLabel = (actionType: string, deviceType?: string | null): string => {
  switch (deviceType) {
    case 'Light-Dimmable':
      if (actionType === 'on') return 'Turn On (100%)';
      if (actionType === 'off') return 'Turn Off';
      if (['25', '50', '75', '100'].includes(actionType)) return `${actionType}%`;
      break;
    case 'Garage Door':
      if (actionType === 'open') return 'Open';
      if (actionType === 'close') return 'Close';
      break;
    case 'Litter Box':
      if (actionType === 'run') return 'Run';
      break;
  }
  // Default labels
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

const getDeviceType = (deviceId: string, devices: Device[]): string | null | undefined => {
  const device = devices.find(d => d.id === deviceId);
  return device?.device_type;
};

export function ActionsTooltip({ actions, devices, className }: ActionsTooltipProps) {
  const actionCount = actions.length;
  
  return (
    <TooltipProvider>
      <Tooltip delayDuration={200}>
        <TooltipTrigger asChild>
          <span className={`inline-flex items-center gap-1 text-xs text-muted-foreground cursor-help hover:text-foreground transition-colors border-b border-dashed border-muted-foreground/50 hover:border-foreground/50 ${className || ''}`}>
            {actionCount} action{actionCount !== 1 ? 's' : ''}
            <Info className="h-3 w-3" />
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-xs">
          <div className="space-y-1">
            <p className="font-medium text-xs mb-1.5">Actions:</p>
            {actions.map((action, idx) => (
              <div key={idx} className="text-xs flex items-center gap-1.5">
                <span className="text-muted-foreground">{idx + 1}.</span>
                <span>{getDeviceName(action.deviceId, devices)}</span>
                <span className="text-muted-foreground">→</span>
                <span className="font-medium">{getActionLabel(action.actionType, getDeviceType(action.deviceId, devices))}</span>
              </div>
            ))}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
