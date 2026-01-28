import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { DeviceCard } from "@/components/dashboard/DeviceCard";
import { QuickActions } from "@/components/dashboard/QuickActions";
import { ActiveAutomations } from "@/components/dashboard/ActiveAutomations";
import { DeviceSummary } from "@/components/dashboard/DeviceSummary";
import { mockDevices, MockDevice } from "@/lib/mockData";
import { useToast } from "@/hooks/use-toast";
import { Session } from "@supabase/supabase-js";
import { PendingApproval } from "@/components/auth/PendingApproval";

const Index = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [devices, setDevices] = useState<MockDevice[]>(mockDevices);
  const [isApproved, setIsApproved] = useState<boolean | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    // Set up auth state listener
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

    // Check for existing session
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

  const handleQuickAction = (actionId: string) => {
    switch (actionId) {
      case "all-lights-off":
        setDevices(prev => prev.map(device => {
          if (device.category === "lights") {
            return { ...device, state: { ...device.state, on: false, brightness: 0 } };
          }
          return device;
        }));
        toast({ title: "All Lights Off", description: "All lights have been turned off" });
        break;
      case "cycle-litter":
        toast({ title: "LitterRobot", description: "Starting cleaning cycle..." });
        break;
      default:
        toast({ title: "Quick Action", description: `Triggered: ${actionId}` });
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

  // Show pending approval page if not approved
  if (isApproved === false) {
    return <PendingApproval email={session.user.email || ""} />;
  }

  // Get featured devices (first 4 for dashboard)
  const featuredDevices = devices.slice(0, 6);

  return (
    <AppLayout>
      <div className="space-y-8 animate-slide-up">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">Welcome back! Here's your home at a glance.</p>
        </div>

        {/* Device Summary */}
        <section>
          <DeviceSummary />
        </section>

        {/* Quick Actions */}
        <section>
          <h2 className="mb-4 text-lg font-semibold text-foreground">Quick Actions</h2>
          <QuickActions onAction={handleQuickAction} />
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredDevices.map((device) => (
              <DeviceCard 
                key={device.id} 
                device={device}
                onToggle={handleDeviceToggle}
              />
            ))}
          </div>
        </section>

        {/* Active Automations */}
        <section>
          <ActiveAutomations />
        </section>
      </div>
    </AppLayout>
  );
};

export default Index;
