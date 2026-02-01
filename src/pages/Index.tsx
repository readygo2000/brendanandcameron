import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { RecentActions } from "@/components/dashboard/RecentActions";
import { DeviceSummary } from "@/components/dashboard/DeviceSummary";
import { QuickActions } from "@/components/dashboard/QuickActions";
import { WebhookDeviceCard } from "@/components/devices/WebhookDeviceCard";
import { useToast } from "@/hooks/use-toast";
import { useDeviceActionLogs } from "@/hooks/useDeviceActionLogs";
import { useAutomations } from "@/hooks/useAutomations";
import { Session } from "@supabase/supabase-js";
import { PendingApproval } from "@/components/auth/PendingApproval";

interface Device {
  id: string;
  name: string;
  room: string | null;
  device_type: string | null;
  platform: string;
  state: Record<string, unknown>;
}

const Index = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [devices, setDevices] = useState<Device[]>([]);
  const [isApproved, setIsApproved] = useState<boolean | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { logAction } = useDeviceActionLogs();
  const { automations } = useAutomations();
  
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

  const fetchDevices = async () => {
    const { data, error } = await supabase
      .from('devices')
      .select('id, name, room, device_type, platform, state')
      .order('name')
      .limit(6);

    if (!error && data) {
      setDevices(data.map(d => ({
        ...d,
        state: (d.state as Record<string, unknown>) || {}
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

    const state = device.state as Record<string, string>;
    let webhookUrl = '';

    // Determine the webhook URL based on action type
    switch (actionType) {
      case 'on':
        webhookUrl = state.webhookOn || state.webhook100 || '';
        break;
      case 'off':
        webhookUrl = state.webhookOff || '';
        break;
      case 'open':
        webhookUrl = state.webhookOpen || '';
        break;
      case 'close':
        webhookUrl = state.webhookClose || '';
        break;
      case 'run':
        webhookUrl = state.webhookRun || '';
        break;
      case '25':
        webhookUrl = state.webhook25 || '';
        break;
      case '50':
        webhookUrl = state.webhook50 || '';
        break;
      case '75':
        webhookUrl = state.webhook75 || '';
        break;
      case '100':
        webhookUrl = state.webhook100 || '';
        break;
    }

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

  const featuredDevices = devices.slice(0, 6);

  return (
    <AppLayout>
      <div className="space-y-8 animate-slide-up">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">Welcome back! Here's your home at a glance.</p>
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

        {/* Device Summary */}
        <section>
          <DeviceSummary />
        </section>

        {/* Featured Devices */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">Devices</h2>
            <button 
              onClick={() => navigate("/devices")}
              className="text-sm font-medium text-primary hover:underline"
            >
              View all
            </button>
          </div>
          {featuredDevices.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">
              No devices configured yet. Go to Devices to add your first device.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featuredDevices.map((device) => (
                <WebhookDeviceCard 
                  key={device.id} 
                  device={device}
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
