import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { RecentActions } from "@/components/dashboard/RecentActions";
import { QuickActions } from "@/components/dashboard/QuickActions";
import { UpcomingAutomations } from "@/components/dashboard/UpcomingAutomations";
import { WebhookDeviceCard } from "@/components/devices/WebhookDeviceCard";
import { useToast } from "@/hooks/use-toast";
import { useDeviceActionLogs } from "@/hooks/useDeviceActionLogs";
import { useAutomations } from "@/hooks/useAutomations";
import { useDeviceFavorites } from "@/hooks/useDeviceFavorites";
import { Session } from "@supabase/supabase-js";
import { PendingApproval } from "@/components/auth/PendingApproval";
import { getWebhookUrlForAction } from "@/lib/deviceWebhooks";

interface Device {
  id: string;
  name: string;
  room: string | null;
  device_type: string | null;
  platform: string;
  state: Record<string, unknown>;
  dashboard_visibility?: string;
}

const Index = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [devices, setDevices] = useState<Device[]>([]);
  const [isApproved, setIsApproved] = useState<boolean | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [firstName, setFirstName] = useState<string | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { logAction } = useDeviceActionLogs();
  const { automations } = useAutomations();
  const { 
    isFavorite, 
    toggleFavorite, 
    canAddMore, 
    favoriteDeviceIds,
    loading: favoritesLoading 
  } = useDeviceFavorites(session?.user?.id);
  
  // Get manual automations for quick actions
  const manualAutomations = automations.filter(a => a.trigger_type === 'manual');

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        if (!session) {
          navigate("/auth");
        } else {
          setTimeout(() => checkApprovalStatus(session.user.id), 0);
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (!session) {
        navigate("/auth");
      } else {
        checkApprovalStatus(session.user.id);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  useEffect(() => {
    if (isApproved) {
      fetchDevices();
    }
  }, [isApproved]);

  const checkApprovalStatus = async (userId: string) => {
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('approved, first_name')
        .eq('user_id', userId)
        .maybeSingle();

      const { data: roles } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);

      setIsApproved(profile?.approved ?? false);
      setFirstName(profile?.first_name ?? null);
      setIsAdmin(roles?.some(r => r.role === 'admin') ?? false);
      setLoading(false);
    } catch (error) {
      console.error('Error checking approval status:', error);
      setIsApproved(false);
      setLoading(false);
    }
  };

  const fetchDevices = async () => {
    const { data, error } = await supabase
      .from('devices')
      .select('id, name, room, device_type, platform, state, dashboard_visibility')
      .order('name');

    if (!error && data) {
      setDevices(data.map(d => ({
        ...d,
        state: (d.state as Record<string, unknown>) || {},
        dashboard_visibility: d.dashboard_visibility || 'none'
      })));
    }
  };

  const handleWebhookAction = async (deviceId: string, actionType: string, webhookUrl: string) => {
    try {
      // Fire the webhook
      await fetch(webhookUrl, { method: 'GET', mode: 'no-cors' });
      
      // Log the action
      await logAction(deviceId, actionType);

      const device = devices.find(d => d.id === deviceId);
      toast({
        title: device?.name || 'Device',
        description: `Action triggered: ${actionType}`,
      });
    } catch (error) {
      console.error('Error triggering webhook:', error);
      toast({
        title: "Error",
        description: "Failed to trigger device action",
        variant: "destructive",
      });
    }
  };

  const handleRepeatAction = async (deviceId: string, actionType: string) => {
    const device = devices.find(d => d.id === deviceId);
    if (!device) return;

    const webhookUrl = getWebhookUrlForAction(device.state, actionType);

    if (webhookUrl) {
      await handleWebhookAction(deviceId, actionType, webhookUrl);
    }
  };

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

  // Filter devices to show only favorited ones
  const favoriteDevices = devices.filter(device => favoriteDeviceIds.has(device.id));

  return (
    <AppLayout>
      <div className="space-y-8 animate-slide-up">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">
            Welcome back{firstName ? `, ${firstName}` : ''}! Here's your home at a glance.
          </p>
        </div>

        {/* Quick Actions */}
        <section>
          <QuickActions 
            devices={devices}
            onTriggerAction={handleWebhookAction}
            manualAutomations={manualAutomations}
          />
        </section>

        {/* Recent Actions */}
        <section>
          <RecentActions onRepeatAction={handleRepeatAction} />
        </section>

        {/* Upcoming Automations */}
        <UpcomingAutomations automations={automations} />

        {/* Favorite Devices */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">My Devices</h2>
            <button 
              onClick={() => navigate("/devices")}
              className="text-sm font-medium text-primary hover:underline"
            >
              Manage favorites
            </button>
          </div>
          {favoritesLoading ? (
            <div className="flex justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : favoriteDevices.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">
              No favorite devices yet. Go to Devices to add favorites.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {favoriteDevices.map((device) => (
                <WebhookDeviceCard 
                  key={device.id} 
                  device={device}
                  isFavorite={isFavorite(device.id)}
                  canFavorite={canAddMore()}
                  onToggleFavorite={toggleFavorite}
                  onAction={handleWebhookAction}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </AppLayout>
  );
};

export default Index;
