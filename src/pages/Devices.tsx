import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { DeviceCard } from "@/components/dashboard/DeviceCard";
import { LitterRobotCard } from "@/components/devices/LitterRobotCard";
import { mockDevices, MockDevice, rooms } from "@/lib/mockData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Search, Filter, RefreshCw, Loader2 } from "lucide-react";
import { DeviceCategory } from "@/lib/types";
import { Session } from "@supabase/supabase-js";
import { PendingApproval } from "@/components/auth/PendingApproval";

interface DbDevice {
  id: string;
  external_id: string;
  name: string;
  room: string | null;
  category: string;
  platform: string;
  status: string;
  state: Record<string, unknown>;
  last_updated: string;
}

// Type guard to cast Json to Record<string, unknown>
const parseDeviceState = (state: unknown): Record<string, unknown> => {
  if (typeof state === 'object' && state !== null) {
    return state as Record<string, unknown>;
  }
  return {};
};

const categories: { value: DeviceCategory | "all"; label: string }[] = [
  { value: "all", label: "All Categories" },
  { value: "lights", label: "Lights" },
  { value: "climate", label: "Climate" },
  { value: "security", label: "Security" },
  { value: "plugs", label: "Smart Plugs" },
  { value: "pet", label: "Pet Care" },
];

export default function Devices() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [devices, setDevices] = useState<MockDevice[]>(mockDevices);
  const [dbDevices, setDbDevices] = useState<DbDevice[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRoom, setSelectedRoom] = useState("All Rooms");
  const [selectedCategory, setSelectedCategory] = useState<DeviceCategory | "all">("all");
  const [isApproved, setIsApproved] = useState<boolean | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  const fetchDevices = useCallback(async () => {
    const { data, error } = await supabase
      .from('devices')
      .select('*')
      .order('last_updated', { ascending: false });

    if (error) {
      console.error('Error fetching devices:', error);
      return;
    }

    // Map data to DbDevice with proper state typing
    const mappedDevices: DbDevice[] = (data || []).map(d => ({
      ...d,
      state: parseDeviceState(d.state),
    }));

    setDbDevices(mappedDevices);
  }, []);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        if (!session) {
          navigate("/auth");
        } else {
          setTimeout(() => {
            checkApprovalStatus(session.user.id);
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
        checkApprovalStatus(session.user.id);
        fetchDevices();
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate, fetchDevices]);

  const checkApprovalStatus = async (userId: string) => {
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('approved')
        .eq('user_id', userId)
        .maybeSingle();

      setIsApproved(profile?.approved ?? false);
      setLoading(false);
    } catch (error) {
      console.error('Error checking approval status:', error);
      setIsApproved(false);
      setLoading(false);
    }
  };

  const handleDeviceToggle = (deviceId: string, newState: boolean) => {
    setDevices(prev => prev.map(device => {
      if (device.id === deviceId) {
        return {
          ...device,
          state: { ...device.state, on: newState }
        };
      }
      return device;
    }));

    const device = devices.find(d => d.id === deviceId);
    toast({
      title: `${device?.name}`,
      description: `Turned ${newState ? "on" : "off"}`,
    });
  };

  const handleSyncAll = async () => {
    setSyncing(true);
    try {
      // Sync Whisker devices
      const { data, error } = await supabase.functions.invoke('whisker-devices', {
        body: { action: 'list' },
      });

      if (error) {
        // Check if it's a "not connected" error
        if (error.message?.includes('not connected') || error.message?.includes('404')) {
          toast({
            title: "No platforms connected",
            description: "Connect a platform in Settings to see real devices.",
          });
        } else {
          throw error;
        }
      } else if (data?.devices) {
        toast({
          title: "Sync Complete",
          description: `Found ${data.devices.length} device(s)`,
        });
        await fetchDevices();
      }
    } catch (error) {
      console.error('Sync error:', error);
      toast({
        title: "Sync Failed",
        description: error instanceof Error ? error.message : "Failed to sync devices",
        variant: "destructive",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleLitterRobotCommand = async (deviceId: string, command: string, value?: boolean) => {
    try {
      const { data, error } = await supabase.functions.invoke('whisker-devices', {
        body: { 
          action: 'command',
          deviceId,
          command,
          value,
        },
      });

      if (error) throw error;

      toast({
        title: "Command Sent",
        description: `${command} command executed successfully`,
      });

      // Refresh devices after command
      setTimeout(() => fetchDevices(), 2000);
    } catch (error) {
      toast({
        title: "Command Failed",
        description: error instanceof Error ? error.message : "Failed to execute command",
        variant: "destructive",
      });
    }
  };

  // Combine mock devices with real devices from DB
  const allDevices = [
    // Real devices from database (LitterRobots, etc.)
    ...dbDevices.map(d => ({
      id: d.id,
      externalId: d.external_id,
      name: d.name,
      room: d.room || 'Unknown',
      category: d.category as DeviceCategory,
      platform: d.platform as 'smartthings' | 'whisker',
      status: d.status as 'online' | 'offline',
      state: d.state,
      isReal: true,
    })),
    // Mock devices for demo (if no real devices)
    ...(dbDevices.length === 0 ? devices.map(d => ({ ...d, isReal: false })) : []),
  ];

  const filteredDevices = allDevices.filter(device => {
    const matchesSearch = device.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         device.room.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRoom = selectedRoom === "All Rooms" || device.room === selectedRoom;
    const matchesCategory = selectedCategory === "all" || device.category === selectedCategory;
    return matchesSearch && matchesRoom && matchesCategory;
  });

  // Separate LitterRobots from other devices
  const litterRobots = filteredDevices.filter(d => d.platform === 'whisker' && d.category === 'pet' && 'isReal' in d && d.isReal);
  const otherDevices = filteredDevices.filter(d => !(d.platform === 'whisker' && d.category === 'pet' && 'isReal' in d && d.isReal));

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

  // Show pending approval page if not approved
  if (isApproved === false) {
    return <PendingApproval email={session.user.email || ""} />;
  }

  return (
    <AppLayout>
      <div className="space-y-6 animate-slide-up">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Devices</h1>
            <p className="text-muted-foreground">Manage and control all your smart devices</p>
          </div>
          <Button onClick={handleSyncAll} disabled={syncing} variant="outline">
            {syncing ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4 mr-2" />
            )}
            Sync All
          </Button>
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search devices..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="flex gap-3">
            <Select value={selectedRoom} onValueChange={setSelectedRoom}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Room" />
              </SelectTrigger>
              <SelectContent>
                {rooms.map(room => (
                  <SelectItem key={room} value={room}>{room}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={selectedCategory} onValueChange={(v) => setSelectedCategory(v as DeviceCategory | "all")}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                {categories.map(cat => (
                  <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* LitterRobot Devices */}
        {litterRobots.length > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold text-foreground flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-device-pet/10 text-device-pet">🐱</span>
              LitterRobot Devices
            </h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {litterRobots.map((device) => (
                <LitterRobotCard
                  key={device.id}
                  device={device as DbDevice & { isReal: boolean; externalId: string }}
                  onCommand={handleLitterRobotCommand}
                />
              ))}
            </div>
          </section>
        )}

        {/* Other Devices */}
        {filteredDevices.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Filter className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-medium text-foreground">No devices found</h3>
            <p className="text-muted-foreground">
              {dbDevices.length === 0 
                ? "Connect a platform in Settings to see your real devices"
                : "Try adjusting your filters"}
            </p>
            {dbDevices.length === 0 && (
              <Button 
                className="mt-4" 
                onClick={() => navigate('/settings')}
              >
                Go to Settings
              </Button>
            )}
          </div>
        ) : otherDevices.length > 0 && (
          <section>
            {litterRobots.length > 0 && (
              <h2 className="mb-4 text-lg font-semibold text-foreground">Other Devices</h2>
            )}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {otherDevices.map((device) => (
                <DeviceCard 
                  key={device.id} 
                  device={device as MockDevice}
                  onToggle={handleDeviceToggle}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </AppLayout>
  );
}
