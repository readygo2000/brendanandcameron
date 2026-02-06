import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { WebhookDeviceCard } from "@/components/devices/WebhookDeviceCard";
import { DeviceListItem } from "@/components/devices/DeviceListItem";
import { AddDeviceDialog } from "@/components/devices/AddDeviceDialog";
import { EditDeviceDialog } from "@/components/devices/EditDeviceDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useDeviceOptions } from "@/hooks/useDeviceOptions";
import { useDeviceActionLogs } from "@/hooks/useDeviceActionLogs";
import { useDeviceFavorites } from "@/hooks/useDeviceFavorites";
import { usePreviewOnly } from "@/hooks/usePreviewOnly";
import { useUserSettings } from "@/hooks/useUserSettings";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { ActionHistoryDialog } from "@/components/devices/ActionHistoryDialog";
import { Search, Filter, Plus, History, Star, LayoutGrid, List } from "lucide-react";
import { Session } from "@supabase/supabase-js";
import { PendingApproval } from "@/components/auth/PendingApproval";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface DbDevice {
  id: string;
  external_id: string;
  name: string;
  room: string | null;
  category: string;
  platform: string;
  status: string;
  device_type: string | null;
  state: Record<string, unknown>;
  last_updated: string;
  dashboard_visibility?: string;
}

const parseDeviceState = (state: unknown): Record<string, unknown> => {
  if (typeof state === 'object' && state !== null) {
    return state as Record<string, unknown>;
  }
  return {};
};

export default function Devices() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [devices, setDevices] = useState<DbDevice[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRoom, setSelectedRoom] = useState<string>("");
  const [selectedType, setSelectedType] = useState<string>("");
  const [isApproved, setIsApproved] = useState<boolean | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deviceToEdit, setDeviceToEdit] = useState<DbDevice | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deviceToDelete, setDeviceToDelete] = useState<DbDevice | null>(null);
  const [roomFilterOpen, setRoomFilterOpen] = useState(false);
  const [typeFilterOpen, setTypeFilterOpen] = useState(false);
  const [actionHistoryOpen, setActionHistoryOpen] = useState(false);
  
  const navigate = useNavigate();
  const { toast } = useToast();
  const { locations, deviceTypes } = useDeviceOptions();
  const { logAction } = useDeviceActionLogs();
  const { 
    isFavorite, 
    toggleFavorite, 
    canAddMore, 
    maxFavorites, 
    currentCount 
  } = useDeviceFavorites(session?.user?.id);
  const { isPreviewOnly } = usePreviewOnly();
  const { settings: userSettings, updateDeviceViewMode, updatePageSize } = useUserSettings(session?.user?.id);
  
  const handleViewModeChange = (value: string) => {
    if (value === "tile" || value === "list") {
      updateDeviceViewMode(value);
    }
  };

  const fetchDevices = useCallback(async () => {
    const { data, error } = await supabase
      .from('devices')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      console.error('Error fetching devices:', error);
      return;
    }

    const mappedDevices: DbDevice[] = (data || []).map(d => ({
      ...d,
      state: parseDeviceState(d.state),
    }));

    setDevices(mappedDevices);
  }, []);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        if (!session) {
          navigate("/auth");
        } else {
          setTimeout(() => {
            checkUserStatus(session.user.id);
            fetchDevices();
          }, 0);
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (!session) {
        navigate("/auth");
      } else {
        checkUserStatus(session.user.id);
        fetchDevices();
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate, fetchDevices]);

  const checkUserStatus = async (userId: string) => {
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('approved, access_expires_at')
        .eq('user_id', userId)
        .maybeSingle();

      const { data: roles } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);

      const isExpired = profile?.access_expires_at && new Date(profile.access_expires_at) < new Date();
      setIsApproved(profile?.approved && !isExpired ? true : false);
      setIsAdmin(roles?.some(r => r.role === 'admin') ?? false);
      setLoading(false);
    } catch (error) {
      console.error('Error checking user status:', error);
      setIsApproved(false);
      setLoading(false);
    }
  };

  const handleDeleteDevice = async () => {
    if (!deviceToDelete) return;

    try {
      const { error } = await supabase
        .from('devices')
        .delete()
        .eq('id', deviceToDelete.id);

      if (error) throw error;

      toast({
        title: "Device Deleted",
        description: `${deviceToDelete.name} has been removed`,
      });
      await fetchDevices();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete device",
        variant: "destructive",
      });
    } finally {
      setDeleteDialogOpen(false);
      setDeviceToDelete(null);
    }
  };

  const filteredDevices = devices.filter(device => {
    const matchesSearch = device.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (device.room?.toLowerCase() || "").includes(searchQuery.toLowerCase());
    const matchesRoom = !selectedRoom || device.room === selectedRoom;
    const matchesType = !selectedType || device.device_type === selectedType;
    return matchesSearch && matchesRoom && matchesType;
  });

  // Pagination
  const pagination = usePagination(filteredDevices, { 
    initialPageSize: userSettings.page_size,
    onPageSizeChange: updatePageSize,
  });

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return null;
  }

  if (isApproved === false) {
    return <PendingApproval email={session.user.email || ""} />;
  }

  return (
    <AppLayout>
      <div className="space-y-3 sm:space-y-4 animate-slide-up">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-foreground truncate">
              Devices
            </h1>
            <Badge variant="outline" className="flex items-center gap-1 shrink-0">
              <Star className="h-3 w-3 fill-device-lights text-device-lights" />
              {currentCount}/{maxFavorites}
            </Badge>
          </div>
          <div className="flex gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={() => setActionHistoryOpen(true)} className="h-8 px-2 sm:px-3">
              <History className="h-4 w-4 sm:mr-1" />
              <span className="hidden sm:inline">History</span>
            </Button>
            {isAdmin && (
              <Button size="sm" onClick={() => setAddDialogOpen(true)} className="h-8 px-2 sm:px-3">
                <Plus className="h-4 w-4 sm:mr-1" />
                <span className="hidden sm:inline">Add</span>
              </Button>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search devices..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
          <div className="flex gap-2 items-center">
            {/* View Toggle */}
            <ToggleGroup 
              type="single" 
              value={userSettings.device_view_mode} 
              onValueChange={handleViewModeChange}
              className="border rounded-md"
            >
              <ToggleGroupItem value="tile" aria-label="Tile view" className="h-8 px-2">
                <LayoutGrid className="h-4 w-4" />
              </ToggleGroupItem>
              <ToggleGroupItem value="list" aria-label="List view" className="h-8 px-2">
                <List className="h-4 w-4" />
              </ToggleGroupItem>
            </ToggleGroup>
            
            {/* Room Filter */}
            <Popover open={roomFilterOpen} onOpenChange={setRoomFilterOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 w-[130px] justify-between text-xs">
                  {selectedRoom || "Location"}
                  <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[180px] p-0">
                <Command>
                  <CommandInput placeholder="Search..." className="h-8" />
                  <CommandList>
                    <CommandEmpty>No location found.</CommandEmpty>
                    <CommandGroup>
                      <CommandItem
                        value=""
                        onSelect={() => {
                          setSelectedRoom("");
                          setRoomFilterOpen(false);
                        }}
                      >
                        <Check className={cn("mr-2 h-3 w-3", !selectedRoom ? "opacity-100" : "opacity-0")} />
                        All Locations
                      </CommandItem>
                      {locations.map((loc) => (
                        <CommandItem
                          key={loc.id}
                          value={loc.value}
                          onSelect={() => {
                            setSelectedRoom(loc.value);
                            setRoomFilterOpen(false);
                          }}
                        >
                          <Check className={cn("mr-2 h-3 w-3", selectedRoom === loc.value ? "opacity-100" : "opacity-0")} />
                          {loc.value}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            {/* Type Filter */}
            <Popover open={typeFilterOpen} onOpenChange={setTypeFilterOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 w-[110px] justify-between text-xs">
                  {selectedType || "Type"}
                  <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[160px] p-0">
                <Command>
                  <CommandInput placeholder="Search..." className="h-8" />
                  <CommandList>
                    <CommandEmpty>No type found.</CommandEmpty>
                    <CommandGroup>
                      <CommandItem
                        value=""
                        onSelect={() => {
                          setSelectedType("");
                          setTypeFilterOpen(false);
                        }}
                      >
                        <Check className={cn("mr-2 h-3 w-3", !selectedType ? "opacity-100" : "opacity-0")} />
                        All Types
                      </CommandItem>
                      {deviceTypes.map((type) => (
                        <CommandItem
                          key={type.id}
                          value={type.value}
                          onSelect={() => {
                            setSelectedType(type.value);
                            setTypeFilterOpen(false);
                          }}
                        >
                          <Check className={cn("mr-2 h-3 w-3", selectedType === type.value ? "opacity-100" : "opacity-0")} />
                          {type.value}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Device Grid/List */}
        {filteredDevices.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-8 text-center">
              <Filter className="h-10 w-10 text-muted-foreground mb-3" />
              <h3 className="font-bold">No devices found</h3>
              <p className="text-sm text-muted-foreground">
                {devices.length === 0 
                  ? isAdmin 
                    ? "Add a device to get started"
                    : "No devices have been configured yet"
                  : "Try adjusting your filters"}
              </p>
              {isAdmin && devices.length === 0 && (
                <Button size="sm" className="mt-3" onClick={() => setAddDialogOpen(true)}>
                  <Plus className="h-4 w-4 mr-1" />
                  Add First Device
                </Button>
              )}
            </CardContent>
          </Card>
        ) : userSettings.device_view_mode === "list" ? (
          <div className="space-y-2">
            {pagination.paginatedItems.map((device) => (
              <DeviceListItem
                key={device.id}
                device={device}
                isAdmin={isAdmin}
                isFavorite={isFavorite(device.id)}
                canFavorite={canAddMore()}
                previewOnly={isPreviewOnly}
                onToggleFavorite={toggleFavorite}
                onEdit={(id) => {
                  const dev = devices.find(d => d.id === id);
                  if (dev) {
                    setDeviceToEdit(dev);
                    setEditDialogOpen(true);
                  }
                }}
                onDelete={(id) => {
                  const dev = devices.find(d => d.id === id);
                  if (dev) {
                    setDeviceToDelete(dev);
                    setDeleteDialogOpen(true);
                  }
                }}
                onAction={async (deviceId, actionType, _webhookUrl) => {
                  await logAction(deviceId, actionType);
                }}
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pagination.paginatedItems.map((device) => (
              <WebhookDeviceCard
                key={device.id}
                device={device}
                isAdmin={isAdmin}
                isFavorite={isFavorite(device.id)}
                canFavorite={canAddMore()}
                previewOnly={isPreviewOnly}
                onToggleFavorite={toggleFavorite}
                onEdit={(id) => {
                  const dev = devices.find(d => d.id === id);
                  if (dev) {
                    setDeviceToEdit(dev);
                    setEditDialogOpen(true);
                  }
                }}
                onDelete={(id) => {
                  const dev = devices.find(d => d.id === id);
                  if (dev) {
                    setDeviceToDelete(dev);
                    setDeleteDialogOpen(true);
                  }
                }}
                onAction={async (deviceId, actionType, _webhookUrl) => {
                  await logAction(deviceId, actionType);
                }}
              />
            ))}
          </div>
        )}

        {/* Pagination Controls */}
        {filteredDevices.length > 0 && (
          <PaginationControls
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            startIndex={pagination.startIndex}
            endIndex={pagination.endIndex}
            pageSize={pagination.pageSize}
            pageSizeOptions={pagination.pageSizeOptions}
            canGoNext={pagination.canGoNext}
            canGoPrev={pagination.canGoPrev}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            onNextPage={pagination.nextPage}
            onPrevPage={pagination.prevPage}
            onFirstPage={pagination.goToFirstPage}
            onLastPage={pagination.goToLastPage}
            compact
          />
        )}
      </div>

      {/* Add Device Dialog */}
      <AddDeviceDialog
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        onDeviceAdded={fetchDevices}
      />


      {/* Edit Device Dialog */}
      <EditDeviceDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        device={deviceToEdit}
        onDeviceUpdated={fetchDevices}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Device</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deviceToDelete?.name}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteDevice} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Action History Dialog */}
      <ActionHistoryDialog
        open={actionHistoryOpen}
        onOpenChange={setActionHistoryOpen}
        filterToCurrentUser={true}
      />
    </AppLayout>
  );
}
