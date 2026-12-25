import { useMemberAccess } from "@/contexts/MemberAccess";
import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { RecentActions } from "@/components/dashboard/RecentActions";
import { Shortcuts } from "@/components/dashboard/Shortcuts";
import { UpcomingAutomations } from "@/components/dashboard/UpcomingAutomations";
import { FavoriteDevices } from "@/components/dashboard/FavoriteDevices";
import { GuideFavorites } from "@/components/dashboard/GuideFavorites";
import { TransitFavorites } from "@/components/dashboard/TransitFavorites";
import { useToast } from "@/hooks/use-toast";
import { useDeviceActionLogs } from "@/hooks/useDeviceActionLogs";
import { useAutomations } from "@/hooks/useAutomations";
import { useDeviceFavorites } from "@/hooks/useDeviceFavorites";
import { useUserSettings, DashboardSection } from "@/hooks/useUserSettings";
import { useGuideFavorites } from "@/hooks/useGuideFavorites";
import { useTransitFavorites } from "@/hooks/useTransitFavorites";
import { usePreviewMode } from "@/contexts/PreviewModeContext";
import { usePreviewDefaults } from "@/hooks/usePreviewDefaults";
import { usePreviewOnly } from "@/hooks/usePreviewOnly";
import { Session } from "@supabase/supabase-js";
import { PendingApproval } from "@/components/auth/PendingApproval";
import { getWebhookUrlForAction } from "@/lib/deviceWebhooks";
import { isRestrictedRoom } from "@/lib/deviceRestrictions";
import { Button } from "@/components/ui/button";
import { Settings2 } from "lucide-react";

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
  const member = useMemberAccess();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [devices, setDevices] = useState<Device[]>([]);
  const [isApproved, setIsApproved] = useState<boolean | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [firstName, setFirstName] = useState<string | null>(null);
  const [isReorderMode, setIsReorderMode] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { logAction } = useDeviceActionLogs();
  const { automations } = useAutomations();
  const { isPreviewMode } = usePreviewMode();
  const { isPreviewOnly } = usePreviewOnly();
  const { 
    defaultDashboardOrder,
    defaultGuideFavorites,
    defaultTransitFavorites,
  } = usePreviewDefaults();
  const { 
    isFavorite, 
    toggleFavorite, 
    canAddMore, 
    favoriteDeviceIds,
    loading: favoritesLoading 
  } = useDeviceFavorites(session?.user?.id);
  const { 
    settings, 
    updateDashboardSectionOrder 
  } = useUserSettings(session?.user?.id);
  const {
    dashboardFavorites,
  } = useGuideFavorites(session?.user?.id);
  const {
    favorites: transitFavorites,
  } = useTransitFavorites(session?.user?.id);

  // Use preview defaults when in preview mode
  const activeDashboardOrder = isPreviewMode ? defaultDashboardOrder : settings.dashboard_section_order;
  const activeGuideFavorites = isPreviewMode ? defaultGuideFavorites : dashboardFavorites;
  const activeTransitFavorites = isPreviewMode ? defaultTransitFavorites : transitFavorites;
  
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
    // Block actions if user is in preview only mode
    if (isPreviewOnly) {
      toast({
        title: "Preview Only",
        description: "You can view but not control devices in preview mode",
        variant: "destructive",
      });
      return;
    }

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
    // Block actions if user is in preview only mode
    if (isPreviewOnly) {
      toast({
        title: "Preview Only",
        description: "You can view but not control devices in preview mode",
        variant: "destructive",
      });
      return;
    }

    const device = devices.find(d => d.id === deviceId);
    if (!device) return;

    // Block non-admins from controlling devices in restricted rooms
    if (!isAdmin && isRestrictedRoom(device.room)) {
      toast({
        title: "Access Restricted",
        description: "You don't have permission to control this device",
        variant: "destructive",
      });
      return;
    }

    const webhookUrl = getWebhookUrlForAction(device.state, actionType);

    if (webhookUrl) {
      await handleWebhookAction(deviceId, actionType, webhookUrl);
    }
  };

  const moveSection = async (sectionKey: DashboardSection, direction: 'up' | 'down') => {
    const currentOrder = settings.dashboard_section_order;
    const index = currentOrder.indexOf(sectionKey);
    if (index === -1) return;

    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= currentOrder.length) return;

    const newOrder = [...currentOrder];
    [newOrder[index], newOrder[newIndex]] = [newOrder[newIndex], newOrder[index]];
    
    await updateDashboardSectionOrder(newOrder);
  };

  const renderSection = (sectionKey: DashboardSection, index: number) => {
    const order = activeDashboardOrder;
    const canMoveUp = index > 0;
    const canMoveDown = index < order.length - 1;
    const showReorder = isReorderMode && !isPreviewMode;

    switch (sectionKey) {
      case 'favorites':
        // In preview mode, show empty favorite devices section
        if (isPreviewMode) {
          return (
            <FavoriteDevices
              key={sectionKey}
              devices={[]}
              favoriteDeviceIds={new Set<string>()}
              isFavorite={() => false}
              canAddMore={() => true}
              toggleFavorite={async () => ({ success: false })}
              onAction={handleWebhookAction}
              loading={false}
              showReorderControls={false}
              onMoveUp={() => {}}
              onMoveDown={() => {}}
              canMoveUp={false}
              canMoveDown={false}
            />
          );
        }
        return (
          <FavoriteDevices
            key={sectionKey}
            devices={devices}
            favoriteDeviceIds={favoriteDeviceIds}
            isFavorite={isFavorite}
            canAddMore={canAddMore}
            toggleFavorite={toggleFavorite}
            onAction={handleWebhookAction}
            loading={favoritesLoading}
            previewOnly={isPreviewOnly}
            isAdmin={isAdmin}
            showReorderControls={showReorder}
            onMoveUp={() => moveSection(sectionKey, 'up')}
            onMoveDown={() => moveSection(sectionKey, 'down')}
            canMoveUp={canMoveUp}
            canMoveDown={canMoveDown}
          />
        );
      case 'quick_actions':
        return (
          <Shortcuts 
            key={sectionKey}
            devices={devices}
            onTriggerAction={handleWebhookAction}
            manualAutomations={isPreviewMode ? [] : manualAutomations}
            previewOnly={isPreviewOnly}
            isAdmin={isAdmin}
            showReorderControls={showReorder}
            onMoveUp={() => moveSection(sectionKey, 'up')}
            onMoveDown={() => moveSection(sectionKey, 'down')}
            canMoveUp={canMoveUp}
            canMoveDown={canMoveDown}
          />
        );
      case 'recent_actions':
        return (
          <RecentActions 
            key={sectionKey}
            onRepeatAction={handleRepeatAction}
            showReorderControls={showReorder}
            onMoveUp={() => moveSection(sectionKey, 'up')}
            onMoveDown={() => moveSection(sectionKey, 'down')}
            canMoveUp={canMoveUp}
            canMoveDown={canMoveDown}
            isPreviewMode={isPreviewMode}
          />
        );
      case 'upcoming_automations':
        return (
          <UpcomingAutomations 
            key={sectionKey}
            automations={automations}
            showReorderControls={showReorder}
            onMoveUp={() => moveSection(sectionKey, 'up')}
            onMoveDown={() => moveSection(sectionKey, 'down')}
            canMoveUp={canMoveUp}
            canMoveDown={canMoveDown}
          />
        );
      case 'guide_favorites':
        // Only render if there are active dashboard favorites
        if (activeGuideFavorites.length === 0) return null;
        return (
          <GuideFavorites
            key={sectionKey}
            dashboardFavorites={activeGuideFavorites}
            showReorderControls={showReorder}
            onMoveUp={() => moveSection(sectionKey, 'up')}
            onMoveDown={() => moveSection(sectionKey, 'down')}
            canMoveUp={canMoveUp}
            canMoveDown={canMoveDown}
          />
        );
      case 'transit_favorites':
        // Only render if there are transit favorites
        if (activeTransitFavorites.length === 0) return null;
        return (
          <TransitFavorites
            key={sectionKey}
            favorites={activeTransitFavorites}
            showReorderControls={showReorder}
            onMoveUp={() => moveSection(sectionKey, 'up')}
            onMoveDown={() => moveSection(sectionKey, 'down')}
            canMoveUp={canMoveUp}
            canMoveDown={canMoveDown}
          />
        );
      default:
        return null;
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

  return (
    <AppLayout>
      <div className="space-y-3 sm:space-y-4 animate-slide-up">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-foreground truncate">
              {isPreviewMode ? 'New User Preview' : firstName ? `Welcome, ${firstName}` : 'Dashboard'}
            </h1>
          </div>
          {!member && !isPreviewMode && (
            <Button
              variant={isReorderMode ? "default" : "outline"}
              size="sm"
              onClick={() => setIsReorderMode(!isReorderMode)}
              className="shrink-0 h-8 px-2 sm:px-3"
            >
              <Settings2 className="h-4 w-4 sm:mr-1" />
              <span className="hidden sm:inline">{isReorderMode ? "Done" : "Reorder"}</span>
            </Button>
          )}
        </div>

        {activeDashboardOrder.map((sectionKey, index) => {
          const section = renderSection(sectionKey, index);
          if (!section) return null;
          return (
            <section key={sectionKey}>
              {section}
            </section>
          );
        })}
      </div>
    </AppLayout>
  );
};

export default Index;
