import { useState, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { History, Bot, Search, Filter, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useShortcuts } from "@/hooks/useShortcuts";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/ui/pagination-controls";

interface ActionLog {
  id: string;
  user_id: string;
  device_id: string;
  action_type: string;
  created_at: string;
  automation_id: string | null;
  performer_name: string | null;
  device?: {
    id: string;
    name: string;
    device_type: string | null;
    room: string | null;
  };
  profile?: {
    first_name: string | null;
    last_name: string | null;
    avatar_url: string | null;
  };
}

interface Device {
  id: string;
  name: string;
  device_type: string | null;
  room: string | null;
}

interface ActionHistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filterToCurrentUser?: boolean;
}

const ACTION_LABELS: Record<string, string> = {
  'on': 'Turned On',
  'off': 'Turned Off',
  'open': 'Opened',
  'close': 'Closed',
  'run': 'Run',
  '25': '25% Brightness',
  '50': '50% Brightness',
  '75': '75% Brightness',
  '100': '100% Brightness',
  'on100': '100% Brightness',
};

const getActionLabel = (actionType: string): string => {
  return ACTION_LABELS[actionType] || actionType;
};

export function ActionHistoryDialog({ 
  open, 
  onOpenChange, 
  filterToCurrentUser = true 
}: ActionHistoryDialogProps) {
  const [actions, setActions] = useState<ActionLog[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [showOnlyMyActions, setShowOnlyMyActions] = useState(filterToCurrentUser);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  
  // Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDevice, setSelectedDevice] = useState<string>("");
  const [selectedAction, setSelectedAction] = useState<string>("");
  const [deviceFilterOpen, setDeviceFilterOpen] = useState(false);
  const [actionFilterOpen, setActionFilterOpen] = useState(false);

  const { 
    isDeviceActionShortcut, 
    addDeviceActionShortcut, 
    removeShortcut, 
    getShortcutId,
    canAddMore 
  } = useShortcuts();

  const toggleShortcut = async (deviceId: string, actionType: string) => {
    if (isDeviceActionShortcut(deviceId, actionType)) {
      const shortcutId = getShortcutId(deviceId, actionType);
      if (shortcutId) {
        await removeShortcut(shortcutId);
      }
    } else {
      await addDeviceActionShortcut(deviceId, actionType);
    }
  };

  const fetchDevices = useCallback(async () => {
    const { data, error } = await supabase
      .from('devices')
      .select('id, name, device_type, room')
      .order('name');
    
    if (!error && data) {
      setDevices(data);
    }
  }, []);

  const fetchActions = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);

      let query = supabase
        .from('device_action_logs')
        .select(`
          id,
          user_id,
          device_id,
          action_type,
          created_at,
          automation_id,
          performer_name,
          devices (
            id,
            name,
            device_type,
            room
          )
        `)
        .order('created_at', { ascending: false })
        .limit(100);

      if (showOnlyMyActions) {
        query = query.eq('user_id', user.id);
      }

      const { data, error } = await query;

      if (error) throw error;

      // Fetch profile info for user actions using secure RPC function
      const userIds = [...new Set((data || []).filter(a => !a.automation_id).map(a => a.user_id))];
      
      let profilesMap: Record<string, { first_name: string | null; last_name: string | null; avatar_url: string | null }> = {};
      
      if (userIds.length > 0) {
        const { data: profiles, error: profilesError } = await supabase
          .rpc('get_public_profiles', { user_ids: userIds });
        
        if (!profilesError && profiles) {
          profilesMap = (profiles as { user_id: string; first_name: string | null; last_name: string | null; avatar_url: string | null }[]).reduce((acc, p) => {
            if (p.user_id) {
              acc[p.user_id] = { first_name: p.first_name, last_name: p.last_name, avatar_url: p.avatar_url };
            }
            return acc;
          }, {} as Record<string, { first_name: string | null; last_name: string | null; avatar_url: string | null }>);
        }
      }

      const enrichedActions = (data || []).map(action => ({
        ...action,
        device: action.devices as ActionLog['device'],
        profile: profilesMap[action.user_id],
      }));

      setActions(enrichedActions);
    } catch (error) {
      console.error('Error fetching action history:', error);
    } finally {
      setLoading(false);
    }
  }, [showOnlyMyActions]);

  useEffect(() => {
    if (open) {
      fetchActions();
      fetchDevices();
    }
  }, [open, fetchActions, fetchDevices]);

  useEffect(() => {
    setShowOnlyMyActions(filterToCurrentUser);
  }, [filterToCurrentUser]);

  const getPerformerDisplay = (action: ActionLog) => {
    if (action.automation_id) {
      return action.performer_name || 'Automation';
    }
    if (action.profile?.first_name || action.profile?.last_name) {
      return `${action.profile.first_name || ''} ${action.profile.last_name || ''}`.trim();
    }
    if (action.performer_name) {
      return action.performer_name;
    }
    return 'Unknown User';
  };

  const getPerformerInitials = (action: ActionLog) => {
    if (action.automation_id) return 'A';
    const first = action.profile?.first_name?.charAt(0) || '';
    const last = action.profile?.last_name?.charAt(0) || '';
    if (first || last) {
      return (first + last).toUpperCase();
    }
    if (action.performer_name) {
      const parts = action.performer_name.split(' ');
      const initials = parts.map(p => p.charAt(0)).join('').toUpperCase();
      return initials.slice(0, 2) || '?';
    }
    return '?';
  };

  // Get unique action types from the fetched actions
  const actionTypes = [...new Set(actions.map(a => a.action_type))].map(type => ({
    value: type,
    label: getActionLabel(type)
  }));

  // Filter actions
  const filteredActions = actions.filter(action => {
    const matchesSearch = 
      (action.device?.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (action.performer_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (action.profile?.first_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (action.profile?.last_name || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesDevice = !selectedDevice || action.device_id === selectedDevice;
    const matchesAction = !selectedAction || action.action_type === selectedAction;
    return matchesSearch && matchesDevice && matchesAction;
  });

  // Pagination
  const pagination = usePagination<ActionLog>(filteredActions, { initialPageSize: 10 });

  // Reset pagination when filters change
  useEffect(() => {
    pagination.setPage(1);
  }, [searchQuery, selectedDevice, selectedAction, showOnlyMyActions]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            Action History
          </DialogTitle>
        </DialogHeader>
        
        {/* Filter Controls */}
        <div className="space-y-3 border-b pb-3">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by device or performer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          
          <div className="flex flex-wrap gap-2 items-center">
            {/* My Actions Toggle */}
            <div className="flex items-center space-x-2">
              <Switch
                id="filter-my-actions"
                checked={showOnlyMyActions}
                onCheckedChange={setShowOnlyMyActions}
              />
              <Label htmlFor="filter-my-actions" className="text-sm whitespace-nowrap">
                My actions only
              </Label>
            </div>
            
            {/* Device Filter */}
            <Popover open={deviceFilterOpen} onOpenChange={setDeviceFilterOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="w-[140px] justify-between">
                  {selectedDevice ? devices.find(d => d.id === selectedDevice)?.name || 'Device' : "All Devices"}
                  <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[200px] p-0">
                <Command>
                  <CommandInput placeholder="Search devices..." />
                  <CommandList>
                    <CommandEmpty>No device found.</CommandEmpty>
                    <CommandGroup>
                      <CommandItem
                        value=""
                        onSelect={() => {
                          setSelectedDevice("");
                          setDeviceFilterOpen(false);
                        }}
                      >
                        <Check className={cn("mr-2 h-4 w-4", !selectedDevice ? "opacity-100" : "opacity-0")} />
                        All Devices
                      </CommandItem>
                      {devices.map((device) => (
                        <CommandItem
                          key={device.id}
                          value={device.name}
                          onSelect={() => {
                            setSelectedDevice(device.id);
                            setDeviceFilterOpen(false);
                          }}
                        >
                          <Check className={cn("mr-2 h-4 w-4", selectedDevice === device.id ? "opacity-100" : "opacity-0")} />
                          {device.name}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            {/* Action Type Filter */}
            <Popover open={actionFilterOpen} onOpenChange={setActionFilterOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="w-[140px] justify-between">
                  {selectedAction ? getActionLabel(selectedAction) : "All Actions"}
                  <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[180px] p-0">
                <Command>
                  <CommandInput placeholder="Search actions..." />
                  <CommandList>
                    <CommandEmpty>No action found.</CommandEmpty>
                    <CommandGroup>
                      <CommandItem
                        value=""
                        onSelect={() => {
                          setSelectedAction("");
                          setActionFilterOpen(false);
                        }}
                      >
                        <Check className={cn("mr-2 h-4 w-4", !selectedAction ? "opacity-100" : "opacity-0")} />
                        All Actions
                      </CommandItem>
                      {actionTypes.map((type) => (
                        <CommandItem
                          key={type.value}
                          value={type.label}
                          onSelect={() => {
                            setSelectedAction(type.value);
                            setActionFilterOpen(false);
                          }}
                        >
                          <Check className={cn("mr-2 h-4 w-4", selectedAction === type.value ? "opacity-100" : "opacity-0")} />
                          {type.label}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            <span className="text-sm text-muted-foreground ml-auto">
              {filteredActions.length} result{filteredActions.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>

        <ScrollArea className="h-[350px] pr-4">
          {loading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex items-center gap-3 p-3 border rounded-lg">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredActions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              {actions.length === 0 ? (
                <>
                  <History className="h-12 w-12 text-muted-foreground/50 mb-4" />
                  <p className="text-muted-foreground">No action history found</p>
                </>
              ) : (
                <>
                  <Filter className="h-12 w-12 text-muted-foreground/50 mb-4" />
                  <p className="text-muted-foreground">No actions match your filters</p>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {pagination.paginatedItems.map((action) => (
                <div 
                  key={action.id}
                  className="flex items-center gap-3 p-3 border rounded-lg hover:bg-muted/50 transition-colors"
                >
                  {action.automation_id ? (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                      <Bot className="h-5 w-5" />
                    </div>
                  ) : (
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={action.profile?.avatar_url || undefined} alt={getPerformerDisplay(action)} />
                      <AvatarFallback className="bg-primary/10 text-primary text-sm">
                        {getPerformerInitials(action)}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-foreground truncate">
                        {action.device?.name || 'Unknown Device'}
                      </p>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        {getActionLabel(action.action_type)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {getPerformerDisplay(action)} • {format(new Date(action.created_at), 'MMM d, yyyy h:mm a')}
                    </p>
                  </div>
                  {action.device && !action.automation_id && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      onClick={() => toggleShortcut(action.device_id, action.action_type)}
                      disabled={!isDeviceActionShortcut(action.device_id, action.action_type) && !canAddMore()}
                      title={isDeviceActionShortcut(action.device_id, action.action_type) ? "Remove from shortcuts" : "Add to shortcuts"}
                    >
                      {isDeviceActionShortcut(action.device_id, action.action_type) ? (
                        <Star className="h-4 w-4 text-secondary fill-secondary" />
                      ) : (
                        <Star className="h-4 w-4" />
                      )}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </ScrollArea>

        {/* Pagination Controls */}
        {filteredActions.length > 0 && (
          <div className="border-t pt-3 mt-3">
            <PaginationControls
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              pageSize={pagination.pageSize}
              totalItems={filteredActions.length}
              startIndex={pagination.startIndex}
              endIndex={pagination.endIndex}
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
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
