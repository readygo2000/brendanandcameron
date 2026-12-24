import { ReviewLights } from "./ReviewLights";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Lightbulb, 
  Power, 
  Plug, 
  Cat, 
  DoorOpen,
  Loader2,
  Trash2,
  Pencil,
  Star,
  ChevronDown,
  ChevronUp
} from "lucide-react";
import { cn } from "@/lib/utils";
import { isRestrictedRoom } from "@/lib/deviceRestrictions";
import { useToast } from "@/hooks/use-toast";
import { getWebhooksFromState } from "@/lib/deviceWebhooks";
import { Slider } from "@/components/ui/slider";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface DeviceListItemProps {
  device: {
    id: string;
    name: string;
    room: string | null;
    device_type: string | null;
    platform: string;
    state: Record<string, unknown>;
  };
  isAdmin?: boolean;
  isFavorite?: boolean;
  canFavorite?: boolean;
  previewOnly?: boolean;
  onToggleFavorite?: (deviceId: string) => Promise<{ success: boolean; error?: string }>;
  onDelete?: (deviceId: string) => void;
  onEdit?: (deviceId: string) => void;
  onAction?: (deviceId: string, actionType: string, webhookUrl: string) => void;
}

export function DeviceListItem({ 
  device, 
  isAdmin = false, 
  isFavorite = false,
  canFavorite = true,
  previewOnly = false,
  onToggleFavorite,
  onDelete, 
  onEdit, 
  onAction 
}: DeviceListItemProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState<string | null>(null);
  const [brightnessValue, setBrightnessValue] = useState(100);
  const [favoriteLoading, setFavoriteLoading] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const webhooks = getWebhooksFromState(device.state);
  const deviceType = device.device_type || "Switch";
  const isRestricted = !isAdmin && isRestrictedRoom(device.room);

  const triggerWebhook = async (url: string, action: string) => {
    if (isRestricted) {
      toast({
        title: "Access Restricted",
        description: "You don't have permission to control this device",
        variant: "destructive",
      });
      return;
    }

    if (previewOnly) {
      toast({
        title: "Preview Only",
        description: "You can view but not control devices in preview mode",
        variant: "destructive",
      });
      return;
    }

    if (!url) {
      toast({
        title: "No Webhook",
        description: "No webhook URL configured for this action",
        variant: "destructive",
      });
      return;
    }

    setLoading(action);
    try {
      await fetch(url, { method: 'GET', mode: 'no-cors' });
      
      if (onAction) {
        const actionKey = action.toLowerCase().replace(/[^a-z0-9]/g, '');
        onAction(device.id, actionKey, url);
      }
      
      toast({
        title: "Command Sent",
        description: `${action} command triggered`,
      });
    } catch (error) {
      console.error('Webhook error:', error);
      toast({
        title: "Command Sent",
        description: `${action} command triggered`,
      });
    } finally {
      setLoading(null);
    }
  };

  const getIcon = () => {
    switch (deviceType) {
      case "Light-Dimmable":
      case "Light-On/Off":
        return Lightbulb;
      case "Garage Door":
        return DoorOpen;
      case "Litter Box":
        return Cat;
      default:
        return Plug;
    }
  };

  const getColorClass = () => {
    switch (deviceType) {
      case "Light-Dimmable":
      case "Light-On/Off":
        return "text-device-lights";
      case "Garage Door":
        return "text-device-security";
      case "Litter Box":
        return "text-device-pet";
      default:
        return "text-device-plugs";
    }
  };

  const Icon = getIcon();

  const handleFavoriteToggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onToggleFavorite) return;
    setFavoriteLoading(true);
    const result = await onToggleFavorite(device.id);
    setFavoriteLoading(false);
    
    if (!result.success && result.error) {
      toast({
        title: "Cannot Favorite",
        description: result.error,
        variant: "destructive",
      });
    }
  };

  const handleBrightnessCommit = (value: number[]) => {
    const newValue = value[0];
    setBrightnessValue(newValue);
    
    let webhookKey = "";
    if (newValue === 0) webhookKey = "webhookOff";
    else if (newValue === 25) webhookKey = "webhook25";
    else if (newValue === 50) webhookKey = "webhook50";
    else if (newValue === 75) webhookKey = "webhook75";
    else webhookKey = "webhook100";

    const url = webhooks[webhookKey];
    if (url) {
      triggerWebhook(url, `${newValue}%`);
    }
  };

  const renderQuickActions = () => {
    if (import.meta.env.MODE === "review") return <ReviewLights device={device} isAdmin={isAdmin}/>;
    switch (deviceType) {
      case "Switch":
      case "Light-On/Off":
        return (
          <div className="flex gap-0.5 sm:gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-6 sm:h-7 px-1.5 sm:px-2"
              onClick={(e) => { e.stopPropagation(); triggerWebhook(webhooks.webhookOn, "On"); }}
              disabled={loading === "On" || isRestricted}
            >
              {loading === "On" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Power className="h-3 w-3" />}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 sm:h-7 px-1.5 sm:px-2 text-xs"
              onClick={(e) => { e.stopPropagation(); triggerWebhook(webhooks.webhookOff, "Off"); }}
              disabled={loading === "Off" || isRestricted}
            >
              {loading === "Off" ? <Loader2 className="h-3 w-3 animate-spin" /> : "Off"}
            </Button>
          </div>
        );
      case "Light-Dimmable":
        return (
          <div className="flex gap-0.5 sm:gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-6 sm:h-7 px-1.5 sm:px-2"
              onClick={(e) => { e.stopPropagation(); setBrightnessValue(100); triggerWebhook(webhooks.webhook100, "On (100%)"); }}
              disabled={loading === "On (100%)" || isRestricted}
            >
              {loading === "On (100%)" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Power className="h-3 w-3" />}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 sm:h-7 px-1.5 sm:px-2 text-xs"
              onClick={(e) => { e.stopPropagation(); setBrightnessValue(0); triggerWebhook(webhooks.webhookOff, "Off"); }}
              disabled={loading === "Off" || isRestricted}
            >
              {loading === "Off" ? <Loader2 className="h-3 w-3 animate-spin" /> : "Off"}
            </Button>
          </div>
        );
      case "Garage Door":
        return (
          <Button
            size="sm"
            variant="ghost"
            className="h-6 sm:h-7 px-1.5 sm:px-2 text-xs"
            onClick={(e) => { e.stopPropagation(); triggerWebhook(webhooks.webhookClose, "Close"); }}
            disabled={loading === "Close" || isRestricted}
          >
            {loading === "Close" ? <Loader2 className="h-3 w-3 animate-spin" /> : "Close"}
          </Button>
        );
      case "Litter Box":
        return (
          <Button
            size="sm"
            variant="ghost"
            className="h-6 sm:h-7 px-1.5 sm:px-2 text-xs"
            onClick={(e) => { e.stopPropagation(); triggerWebhook(webhooks.webhookRun, "Run"); }}
            disabled={loading === "Run" || isRestricted}
          >
            {loading === "Run" ? <Loader2 className="h-3 w-3 animate-spin" /> : "Run"}
          </Button>
        );
      default:
        return null;
    }
  };

  const renderExpandedControls = () => {
    if (deviceType !== "Light-Dimmable") return null;
    
    return (
      <div className="pt-3 pb-1 px-4 space-y-2">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>Brightness</span>
          <span>{brightnessValue}%</span>
        </div>
        <Slider
          value={[brightnessValue]}
          onValueChange={(v) => setBrightnessValue(v[0])}
          onValueCommit={handleBrightnessCommit}
          max={100}
          step={25}
          className="cursor-pointer"
          disabled={isRestricted}
        />
        <div className="flex justify-between text-[10px] text-muted-foreground">
          <span>0%</span>
          <span>25%</span>
          <span>50%</span>
          <span>75%</span>
          <span>100%</span>
        </div>
      </div>
    );
  };

  const hasDimmableSlider = import.meta.env.MODE !== "review" && deviceType === "Light-Dimmable";

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <div className="border rounded-lg bg-card hover:bg-accent/50 transition-colors">
        <CollapsibleTrigger asChild disabled={!hasDimmableSlider}>
          <div className={cn(
            "flex items-center gap-2 sm:gap-3 p-2 sm:p-3",
            hasDimmableSlider && "cursor-pointer"
          )}>
            {/* Icon */}
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-background">
              <Icon className={cn("h-3.5 w-3.5 sm:h-4 sm:w-4", getColorClass())} />
            </div>
            
            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h3 className="font-medium text-xs sm:text-sm text-foreground truncate">{device.name}</h3>
                <Badge variant="outline" className="text-[9px] sm:text-[10px] shrink-0 hidden sm:inline-flex">
                  {deviceType}
                </Badge>
              </div>
              <p className="text-[10px] sm:text-xs text-muted-foreground truncate">{device.room || "No location"}</p>
            </div>

            {/* Quick actions */}
            <div className="flex items-center gap-0.5 sm:gap-1">
              {renderQuickActions()}
              
              {onToggleFavorite && (
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "h-6 w-6 sm:h-7 sm:w-7",
                    isFavorite 
                      ? "text-device-lights hover:text-device-lights" 
                      : "text-muted-foreground hover:text-device-lights"
                  )}
                  onClick={handleFavoriteToggle}
                  disabled={favoriteLoading || (!isFavorite && !canFavorite)}
                >
                  {favoriteLoading ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Star className={cn("h-3 w-3", isFavorite && "fill-current")} />
                  )}
                </Button>
              )}
              
              {isAdmin && onEdit && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 sm:h-7 sm:w-7 text-muted-foreground hover:text-foreground"
                  onClick={(e) => { e.stopPropagation(); onEdit(device.id); }}
                >
                  <Pencil className="h-3 w-3" />
                </Button>
              )}
              
              {isAdmin && onDelete && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 sm:h-7 sm:w-7 text-destructive hover:text-destructive"
                  onClick={(e) => { e.stopPropagation(); onDelete(device.id); }}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              )}

              {hasDimmableSlider && (
                <div className="text-muted-foreground">
                  {isExpanded ? <ChevronUp className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <ChevronDown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
                </div>
              )}
            </div>
          </div>
        </CollapsibleTrigger>
        
        <CollapsibleContent>
          {renderExpandedControls()}
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}
