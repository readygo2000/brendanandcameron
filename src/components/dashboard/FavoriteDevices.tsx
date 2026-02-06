import { useNavigate } from "react-router-dom";
import { Star } from "lucide-react";
import { DeviceListItem } from "@/components/devices/DeviceListItem";
import { DashboardSection } from "./DashboardSection";

interface Device {
  id: string;
  name: string;
  room: string | null;
  device_type: string | null;
  platform: string;
  state: Record<string, unknown>;
  dashboard_visibility?: string;
}

interface FavoriteDevicesProps {
  devices: Device[];
  favoriteDeviceIds: Set<string>;
  isFavorite: (id: string) => boolean;
  canAddMore: () => boolean;
  toggleFavorite: (deviceId: string) => Promise<{ success: boolean; error?: string }>;
  onAction: (deviceId: string, actionType: string, webhookUrl: string) => Promise<void>;
  loading: boolean;
  previewOnly?: boolean;
  isAdmin?: boolean;
  showReorderControls?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
}

export function FavoriteDevices({
  devices,
  favoriteDeviceIds,
  isFavorite,
  canAddMore,
  toggleFavorite,
  onAction,
  loading,
  previewOnly = false,
  isAdmin = false,
  showReorderControls,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
}: FavoriteDevicesProps) {
  const navigate = useNavigate();
  const favoriteDevices = devices.filter(device => favoriteDeviceIds.has(device.id));

  return (
    <DashboardSection
      title="Favorite Devices"
      icon={Star}
      action={{
        label: "Manage favorites",
        onClick: () => navigate("/devices"),
      }}
      showDragHandle={showReorderControls}
      onMoveUp={onMoveUp}
      onMoveDown={onMoveDown}
      canMoveUp={canMoveUp}
      canMoveDown={canMoveDown}
    >
      {loading ? (
        <div className="flex justify-center py-4">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : favoriteDevices.length === 0 ? (
        <p className="text-muted-foreground text-center text-sm py-3">
          No favorites yet. Go to Devices to add some.
        </p>
      ) : (
        <div className="space-y-1.5">
          {favoriteDevices.map((device) => (
            <DeviceListItem
              key={device.id}
              device={device}
              isAdmin={isAdmin}
              isFavorite={isFavorite(device.id)}
              canFavorite={canAddMore()}
              previewOnly={previewOnly}
              onToggleFavorite={toggleFavorite}
              onAction={onAction}
            />
          ))}
        </div>
      )}
    </DashboardSection>
  );
}
