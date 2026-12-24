import { ReviewLights } from "./ReviewLights";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { 
  Lightbulb, 
  Power, 
  Plug, 
  Cat, 
  DoorOpen,
  Loader2,
  Trash2,
  Pencil,
  Star
} from "lucide-react";
import { cn } from "@/lib/utils";
import { isRestrictedRoom } from "@/lib/deviceRestrictions";
import { useToast } from "@/hooks/use-toast";
import { getWebhooksFromState } from "@/lib/deviceWebhooks";

interface WebhookDeviceCardProps {
  device: {
    id: string;
    name: string;
    room: string | null;
    device_type: string | null;
    platform: string;
    state: Record<string, unknown>;
    dashboard_visibility?: string;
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

export function WebhookDeviceCard({ 
  device, 
  isAdmin = false, 
  isFavorite = false,
  canFavorite = true,
  previewOnly = false,
  onToggleFavorite,
  onDelete, 
  onEdit, 
  onAction 
}: WebhookDeviceCardProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState<string | null>(null);
  const [brightnessValue, setBrightnessValue] = useState(100);
  const [favoriteLoading, setFavoriteLoading] = useState(false);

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
      // Fire the webhook (no-cors mode since we're calling external URLs)
      await fetch(url, { 
        method: 'GET',
        mode: 'no-cors',
      });
      
      // Call the onAction callback if provided (for logging)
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

  const getBgClass = () => {
    switch (deviceType) {
      case "Light-Dimmable":
      case "Light-On/Off":
        return "bg-device-lights-muted border-device-lights";
      case "Garage Door":
        return "bg-device-security-muted border-device-security";
      case "Litter Box":
        return "bg-device-pet-muted border-device-pet";
      default:
        return "bg-device-plugs-muted border-device-plugs";
    }
  };

  const Icon = getIcon();

  const handleFavoriteToggle = async () => {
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

  const handleBrightnessChange = (value: number[]) => {
    setBrightnessValue(value[0]);
  };

  const handleBrightnessCommit = (value: number[]) => {
    const newValue = value[0];
    setBrightnessValue(newValue);
    
    // Trigger appropriate webhook based on slider position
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

  const renderControls = () => {
    if (import.meta.env.MODE === "review")
      return <div className="mt-4"><ReviewLights device={device} isAdmin={isAdmin}/></div>;
    switch (deviceType) {
      case "Switch":
      case "Light-On/Off":
        return (
          <div className="flex gap-2 mt-4">
            <Button
              size="sm"
              variant="outline"
              className="flex-1"
              onClick={() => triggerWebhook(webhooks.webhookOn, "On")}
              disabled={loading === "On" || isRestricted}
            >
              {loading === "On" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4 mr-1" />}
              On
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="flex-1"
              onClick={() => triggerWebhook(webhooks.webhookOff, "Off")}
              disabled={loading === "Off" || isRestricted}
            >
              {loading === "Off" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4 mr-1" />}
              Off
            </Button>
          </div>
        );

      case "Light-Dimmable":
        return (
          <div className="mt-4 space-y-3">
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setBrightnessValue(100);
                  triggerWebhook(webhooks.webhook100, "On (100%)");
                }}
                disabled={loading === "On (100%)" || isRestricted}
              >
                {loading === "On (100%)" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4 mr-1" />}
                On
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setBrightnessValue(0);
                  triggerWebhook(webhooks.webhookOff, "Off");
                }}
                disabled={loading === "Off" || isRestricted}
              >
                {loading === "Off" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4 mr-1" />}
                Off
              </Button>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Brightness</span>
                <span>{brightnessValue}%</span>
              </div>
              <Slider
                value={[brightnessValue]}
                onValueChange={handleBrightnessChange}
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
          </div>
        );

      case "Garage Door":
        return (
          <div className="mt-4">
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => triggerWebhook(webhooks.webhookClose, "Close")}
              disabled={loading === "Close" || isRestricted}
            >
              {loading === "Close" ? <Loader2 className="h-4 w-4 animate-spin" /> : <DoorOpen className="h-4 w-4 mr-1" />}
              Close Garage
            </Button>
          </div>
        );

      case "Litter Box":
        return (
          <div className="mt-4">
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => triggerWebhook(webhooks.webhookRun, "Run")}
              disabled={loading === "Run" || isRestricted}
            >
              {loading === "Run" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cat className="h-4 w-4 mr-1" />}
              Run Litter Box
            </Button>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <Card className={cn(
      "transition-all duration-200 border-2",
      getBgClass()
    )}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-card shadow-sm">
              <Icon className={cn("h-5 w-5", getColorClass())} />
            </div>
            <div>
              <h3 className="font-medium text-foreground">{device.name}</h3>
              <p className="text-sm text-muted-foreground">{device.room || "No location"}</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {onToggleFavorite && (
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  "h-7 w-7",
                  isFavorite 
                    ? "text-device-lights hover:text-device-lights" 
                    : "text-muted-foreground hover:text-device-lights"
                )}
                onClick={handleFavoriteToggle}
                disabled={favoriteLoading || (!isFavorite && !canFavorite)}
                title={isFavorite ? "Remove from favorites" : canFavorite ? "Add to favorites" : "Maximum favorites reached"}
              >
                {favoriteLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Star className={cn("h-4 w-4", isFavorite && "fill-current")} />
                )}
              </Button>
            )}
            {isAdmin && onEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                onClick={() => onEdit(device.id)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}
            {isAdmin && onDelete && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-destructive hover:text-destructive"
                onClick={() => onDelete(device.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        <div className="mt-2">
          <Badge variant="outline" className="text-xs">
            {deviceType}
          </Badge>
        </div>

        {renderControls()}
      </CardContent>
    </Card>
  );
}
