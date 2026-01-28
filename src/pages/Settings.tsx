import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { 
  Link as LinkIcon, 
  Unlink, 
  CheckCircle2, 
  XCircle, 
  Moon, 
  Sun,
  RefreshCw,
  Loader2,
  Cat,
  Shield
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Session } from "@supabase/supabase-js";
import { UserManagement } from "@/components/admin/UserManagement";
import { PendingApproval } from "@/components/auth/PendingApproval";
import { fetchLitterRobots } from "@/lib/whiskerClient";

interface PlatformConnection {
  id: string;
  name: string;
  description: string;
  connected: boolean;
  lastSync?: string;
  color: string;
  icon: typeof Cat;
}

const platformsConfig: Omit<PlatformConnection, 'connected' | 'lastSync'>[] = [
  {
    id: "smartthings",
    name: "SmartThings",
    description: "Connect your Samsung SmartThings devices",
    color: "bg-platform-smartthings",
    icon: LinkIcon,
  },
  {
    id: "whisker",
    name: "Whisker (LitterRobot)",
    description: "Connect your LitterRobot devices",
    color: "bg-platform-whisker",
    icon: Cat,
  },
];

export default function Settings() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [connections, setConnections] = useState<PlatformConnection[]>([]);
  const [whiskerDialogOpen, setWhiskerDialogOpen] = useState(false);
  const [whiskerEmail, setWhiskerEmail] = useState("");
  const [whiskerPassword, setWhiskerPassword] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isApproved, setIsApproved] = useState<boolean | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  const getFunctionInvokeErrorMessage = async (
    error: unknown,
    response?: Response
  ): Promise<string> => {
    // Supabase functions invoke() provides the raw Response on non-2xx.
    // Surface the JSON/text body so we can see the real upstream error (e.g. 403 vs 401).
    if (response) {
      try {
        const contentType = response.headers.get("Content-Type") ?? "";
        if (contentType.includes("application/json")) {
          const body = await response.json().catch(() => null);
          if (body && typeof body === "object") {
            const maybeError = (body as any).error;
            if (typeof maybeError === "string" && maybeError.trim()) return maybeError;
            const maybeMessage = (body as any).message;
            if (typeof maybeMessage === "string" && maybeMessage.trim()) return maybeMessage;
            return JSON.stringify(body);
          }
        }
        const text = await response.text().catch(() => "");
        if (text.trim()) return text;
      } catch {
        // ignore parsing issues
      }
    }

    return error instanceof Error ? error.message : "Request failed";
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        if (!session) {
          navigate("/auth");
        } else {
          setTimeout(() => {
            checkUserStatus(session.user.id);
            fetchConnections();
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
        fetchConnections();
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
        .select('approved')
        .eq('user_id', userId)
        .maybeSingle();

      const { data: roles } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);

      setIsApproved(profile?.approved ?? false);
      setIsAdmin(roles?.some(r => r.role === 'admin') ?? false);
      setLoading(false);
    } catch (error) {
      console.error('Error checking user status:', error);
      setLoading(false);
    }
  };

  const fetchConnections = async () => {
    const { data, error } = await supabase
      .from('platform_connections')
      .select('*');

    if (error) {
      console.error('Error fetching connections:', error);
      return;
    }

    const updatedConnections = platformsConfig.map(platform => {
      const dbConnection = data?.find(c => c.platform === platform.id);
      return {
        ...platform,
        connected: dbConnection?.connected ?? false,
        lastSync: dbConnection?.last_sync ?? undefined,
      };
    });

    setConnections(updatedConnections);
  };

  const toggleDarkMode = () => {
    const newMode = !darkMode;
    setDarkMode(newMode);
    document.documentElement.classList.toggle("dark", newMode);
  };

  const handleWhiskerConnect = async () => {
    if (!whiskerEmail || !whiskerPassword) {
      toast({
        title: "Error",
        description: "Please enter your Whisker email and password",
        variant: "destructive",
      });
      return;
    }

    setConnecting(true);
    try {
      const { data, error, response } = await supabase.functions.invoke('whisker-auth', {
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
        body: {
          action: 'login',
          email: whiskerEmail,
          password: whiskerPassword,
        },
      });

      if (error) {
        throw new Error(await getFunctionInvokeErrorMessage(error, response));
      }

      if (data?.success) {
        toast({
          title: "Connected!",
          description: "Successfully connected to Whisker. Syncing devices...",
        });
        setWhiskerDialogOpen(false);
        setWhiskerEmail("");
        setWhiskerPassword("");
        await fetchConnections();
        
        // Immediately sync devices
        await handleSync("whisker");
      } else {
        throw new Error(data?.error || "Connection failed");
      }
    } catch (error) {
      console.error('Whisker connection error:', error);
      toast({
        title: "Connection Failed",
        description: error instanceof Error ? error.message : "Failed to connect to Whisker",
        variant: "destructive",
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async (platformId: string) => {
    try {
      if (platformId === 'whisker') {
        const { error } = await supabase.functions.invoke('whisker-auth', {
          body: { action: 'logout' },
        });
        if (error) throw error;
      }

      toast({
        title: "Disconnected",
        description: "Platform has been disconnected.",
      });
      await fetchConnections();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to disconnect platform",
        variant: "destructive",
      });
    }
  };

  const handleSync = async (platformId: string) => {
    setSyncing(platformId);
    try {
      if (platformId === 'whisker') {
        // Use client-side API call (bypasses server blocking)
        const result = await fetchLitterRobots();
        
        if (result.error) {
          // Check for CORS or blocking issues
          const errorMsg = result.error.toLowerCase();
          const isCorsOrBlocked = errorMsg.includes('cors') || 
                                   errorMsg.includes('network') || 
                                   errorMsg.includes('failed to fetch');
          
          if (isCorsOrBlocked) {
            toast({
              title: "Browser Restriction",
              description: "The Whisker API is blocking browser requests (CORS). This requires a native mobile app to work. Would you like to set that up instead?",
              variant: "destructive",
            });
            return;
          }
          throw new Error(result.error);
        }

        if (result.devices) {
          // Save devices to database
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            for (const robot of result.devices) {
              await supabase
                .from('devices')
                .upsert({
                  user_id: user.id,
                  platform: 'whisker',
                  external_id: robot.litterRobotId,
                  name: robot.litterRobotNickname || `LitterRobot ${robot.litterRobotSerial}`,
                  category: 'pet',
                  status: robot.unitStatus === 'RDY' ? 'online' : 'offline',
                  state: {
                    unitStatus: robot.unitStatus,
                    cycleCount: robot.cycleCount,
                    litterLevel: robot.litterLevel,
                    nightLightActive: robot.nightLightActive,
                    panelLockActive: robot.panelLockActive,
                    sleepModeActive: robot.sleepModeActive,
                    cleanCycleWaitTimeMinutes: robot.cleanCycleWaitTimeMinutes,
                  },
                  last_updated: new Date().toISOString(),
                }, { onConflict: 'external_id' });
            }
            
            // Update last_sync on platform connection
            await supabase
              .from('platform_connections')
              .update({ last_sync: new Date().toISOString() })
              .eq('platform', 'whisker')
              .eq('user_id', user.id);
          }

          toast({
            title: "Sync Complete",
            description: `Found ${result.devices.length} LitterRobot device(s)`,
          });
        }
      }
      await fetchConnections();
    } catch (error) {
      console.error('Sync error:', error);
      toast({
        title: "Sync Failed",
        description: error instanceof Error ? error.message : "Failed to sync devices",
        variant: "destructive",
      });
    } finally {
      setSyncing(null);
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

  return (
    <AppLayout>
      <div className="space-y-6 animate-slide-up">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Settings</h1>
            <p className="text-muted-foreground">Manage your account and connected platforms</p>
          </div>
          {isAdmin && (
            <Badge className="bg-primary/10 text-primary border-primary/20">
              <Shield className="h-3 w-3 mr-1" />
              Admin
            </Badge>
          )}
        </div>

        {/* Admin User Management */}
        {isAdmin && (
          <UserManagement />
        )}

        {/* Appearance */}
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>Customize how the app looks</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {darkMode ? (
                  <Moon className="h-5 w-5 text-primary" />
                ) : (
                  <Sun className="h-5 w-5 text-device-lights" />
                )}
                <div>
                  <Label htmlFor="dark-mode" className="font-medium">Dark Mode</Label>
                  <p className="text-sm text-muted-foreground">
                    Use dark theme for easier viewing at night
                  </p>
                </div>
              </div>
              <Switch
                id="dark-mode"
                checked={darkMode}
                onCheckedChange={toggleDarkMode}
              />
            </div>
          </CardContent>
        </Card>

        {/* Platform Connections */}
        <Card>
          <CardHeader>
            <CardTitle>Platform Connections</CardTitle>
            <CardDescription>Connect your smart home platforms to control devices</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {connections.map((platform) => (
              <div 
                key={platform.id}
                className="flex items-center gap-4 rounded-lg border p-4"
              >
                <div className={cn(
                  "flex h-12 w-12 items-center justify-center rounded-xl text-white",
                  platform.color
                )}>
                  <platform.icon className="h-6 w-6" />
                </div>
                
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-foreground">{platform.name}</h3>
                    {platform.connected ? (
                      <Badge className="bg-device-security/10 text-device-security border-device-security/20">
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        Connected
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">
                        <XCircle className="h-3 w-3 mr-1" />
                        Not Connected
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{platform.description}</p>
                  {platform.lastSync && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Last synced: {new Date(platform.lastSync).toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="flex gap-2">
                  {platform.connected ? (
                    <>
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => handleSync(platform.id)}
                        disabled={syncing === platform.id}
                      >
                        {syncing === platform.id ? (
                          <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4 mr-1" />
                        )}
                        Sync
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => handleDisconnect(platform.id)}
                      >
                        <Unlink className="h-4 w-4 mr-1" />
                        Disconnect
                      </Button>
                    </>
                  ) : platform.id === 'whisker' ? (
                    <Dialog open={whiskerDialogOpen} onOpenChange={setWhiskerDialogOpen}>
                      <DialogTrigger asChild>
                        <Button size="sm">
                          <LinkIcon className="h-4 w-4 mr-1" />
                          Connect
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Connect to Whisker</DialogTitle>
                          <DialogDescription>
                            Enter your Whisker account credentials to connect your LitterRobot devices.
                            Your password is not stored - only secure authentication tokens.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div className="space-y-2">
                            <Label htmlFor="whisker-email">Email</Label>
                            <Input
                              id="whisker-email"
                              type="email"
                              placeholder="you@example.com"
                              value={whiskerEmail}
                              onChange={(e) => setWhiskerEmail(e.target.value)}
                              autoComplete="email"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="whisker-password">Password</Label>
                            <Input
                              id="whisker-password"
                              type="password"
                              placeholder="••••••••"
                              value={whiskerPassword}
                              onChange={(e) => setWhiskerPassword(e.target.value)}
                              autoComplete="current-password"
                            />
                          </div>
                        </div>
                        <DialogFooter>
                          <Button variant="outline" onClick={() => setWhiskerDialogOpen(false)}>
                            Cancel
                          </Button>
                          <Button onClick={handleWhiskerConnect} disabled={connecting}>
                            {connecting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                            Connect
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  ) : (
                    <Button 
                      size="sm"
                      onClick={() => {
                        toast({
                          title: "Coming Soon",
                          description: "SmartThings integration will be implemented in the next phase.",
                        });
                      }}
                    >
                      <LinkIcon className="h-4 w-4 mr-1" />
                      Connect
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Account */}
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
            <CardDescription>Manage your account settings</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-foreground">{session.user.email}</p>
                <p className="text-sm text-muted-foreground">
                  Member since {new Date(session.user.created_at).toLocaleDateString()}
                </p>
              </div>
              <Button 
                variant="outline" 
                className="text-destructive hover:text-destructive"
                onClick={async () => {
                  await supabase.auth.signOut();
                  navigate("/auth");
                }}
              >
                Sign Out
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
