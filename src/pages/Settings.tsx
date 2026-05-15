import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { 
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { 
  Moon, 
  Sun,
  Shield,
  Users,
  Settings2,
  LayoutDashboard,
  Activity,
  LogOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Session } from "@supabase/supabase-js";
import { UserManagement } from "@/components/admin/UserManagement";
import { DeviceOptionsManager } from "@/components/admin/DeviceOptionsManager";
import { MaxFavoritesSettings } from "@/components/settings/MaxFavoritesSettings";
import { SessionLengthSettings } from "@/components/settings/SessionLengthSettings";
import { DefaultLandingPageSettings } from "@/components/settings/DefaultLandingPageSettings";
import { DefaultOrderSettings } from "@/components/admin/DefaultOrderSettings";
import { UserActivityLogs } from "@/components/admin/UserActivityLogs";
import { PendingApproval } from "@/components/auth/PendingApproval";
import { AvatarUpload } from "@/components/settings/AvatarUpload";
import { useProfile } from "@/hooks/useProfile";

export default function Settings() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isApproved, setIsApproved] = useState<boolean | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { profile, refreshProfile } = useProfile(session?.user?.id);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        if (!session) {
          navigate("/auth");
        } else {
          setTimeout(() => {
            checkUserStatus(session.user.id);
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
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setDarkMode(isDark);
  }, []);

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
      setLoading(false);
    }
  };

  const toggleDarkMode = () => {
    const newMode = !darkMode;
    setDarkMode(newMode);
    document.documentElement.classList.toggle("dark", newMode);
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
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-foreground">
            Settings
          </h1>
          {isAdmin && (
            <Badge className="bg-primary/10 text-primary border-primary/20 shrink-0">
              <Shield className="h-3 w-3 mr-1" />
              Admin
            </Badge>
          )}
        </div>

        {/* Admin Section - Collapsible Accordion */}
        {isAdmin && (
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-primary" />
                <CardTitle>Admin Settings</CardTitle>
              </div>
              <CardDescription>
                Manage users, devices, and app-wide configurations
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <Accordion type="single" collapsible className="w-full">
                {/* User Management */}
                <AccordionItem value="users" className="border-b-0">
                  <AccordionTrigger className="hover:no-underline py-3">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-muted-foreground" />
                      <span>User Management</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pt-2 pb-4">
                    <UserManagement embedded />
                  </AccordionContent>
                </AccordionItem>

                {/* Device Configuration */}
                <AccordionItem value="devices" className="border-b-0">
                  <AccordionTrigger className="hover:no-underline py-3">
                    <div className="flex items-center gap-2">
                      <Settings2 className="h-4 w-4 text-muted-foreground" />
                      <span>Device Configuration</span>
                    </div>
                  </AccordionTrigger>
                <AccordionContent className="pt-2 pb-4">
                    <DeviceOptionsManager embedded />
                    <div className="mt-4">
                      <MaxFavoritesSettings embedded />
                    </div>
                    <div className="mt-4">
                      <SessionLengthSettings embedded />
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* Default Order Settings */}
                <AccordionItem value="defaults" className="border-b-0">
                  <AccordionTrigger className="hover:no-underline py-3">
                    <div className="flex items-center gap-2">
                      <LayoutDashboard className="h-4 w-4 text-muted-foreground" />
                      <span>Default Order & Preview</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pt-2 pb-4">
                    <DefaultOrderSettings embedded />
                  </AccordionContent>
                </AccordionItem>

                {/* User Activity Logs */}
                <AccordionItem value="activity" className="border-b-0">
                  <AccordionTrigger className="hover:no-underline py-3">
                    <div className="flex items-center gap-2">
                      <Activity className="h-4 w-4 text-muted-foreground" />
                      <span>User Activity Logs</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pt-2 pb-4">
                    <UserActivityLogs embedded />
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </CardContent>
          </Card>
        )}

        {/* Preferences */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Preferences</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-4">
            {/* Dark Mode */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {darkMode ? (
                  <Moon className="h-5 w-5 text-primary" />
                ) : (
                  <Sun className="h-5 w-5 text-device-lights" />
                )}
                <div>
                  <Label htmlFor="dark-mode" className="font-medium text-sm">Dark Mode</Label>
                  <p className="text-xs text-muted-foreground">
                    Easier viewing at night
                  </p>
                </div>
              </div>
              <Switch
                id="dark-mode"
                checked={darkMode}
                onCheckedChange={toggleDarkMode}
              />
            </div>
            
            {/* Default Landing Page */}
            <div className="border-t pt-4">
              <DefaultLandingPageSettings userId={session?.user?.id} />
            </div>
          </CardContent>
        </Card>

        {/* Profile Photo */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Profile Photo</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <AvatarUpload
              userId={session.user.id}
              currentAvatarUrl={profile?.avatar_url || null}
              firstName={profile?.first_name || null}
              lastName={profile?.last_name || null}
              onAvatarChange={() => refreshProfile()}
            />
          </CardContent>
        </Card>

        {/* Account Info */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Account</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Name</span>
                <span className="text-sm font-medium">
                  {profile?.first_name || profile?.last_name 
                    ? `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim()
                    : 'Not set'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Email</span>
                <span className="text-sm font-medium truncate max-w-[200px]">{session.user.email}</span>
              </div>
            </div>
            <div className="border-t mt-4 pt-4">
              <Button
                variant="outline"
                className="w-full justify-center gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={async () => {
                  const { error } = await supabase.auth.signOut();
                  if (error) {
                    toast({ title: "Error signing out", description: error.message, variant: "destructive" });
                  } else {
                    navigate("/auth");
                  }
                }}
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
