import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { 
  Link as LinkIcon, 
  Unlink, 
  CheckCircle2, 
  XCircle, 
  Moon, 
  Sun,
  RefreshCw
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Session } from "@supabase/supabase-js";

interface PlatformConnection {
  id: string;
  name: string;
  description: string;
  connected: boolean;
  lastSync?: string;
  color: string;
}

const platforms: PlatformConnection[] = [
  {
    id: "smartthings",
    name: "SmartThings",
    description: "Connect your Samsung SmartThings devices",
    connected: false,
    color: "bg-platform-smartthings",
  },
  {
    id: "whisker",
    name: "Whisker (LitterRobot)",
    description: "Connect your LitterRobot devices",
    connected: true,
    lastSync: new Date().toISOString(),
    color: "bg-platform-whisker",
  },
];

export default function Settings() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [connections, setConnections] = useState(platforms);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        setLoading(false);
        if (!session) {
          navigate("/auth");
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
      if (!session) {
        navigate("/auth");
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setDarkMode(isDark);
  }, []);

  const toggleDarkMode = () => {
    const newMode = !darkMode;
    setDarkMode(newMode);
    document.documentElement.classList.toggle("dark", newMode);
  };

  const handleConnect = (platformId: string) => {
    toast({
      title: "Connection Required",
      description: "Platform authentication will be implemented with backend integration.",
    });
  };

  const handleDisconnect = (platformId: string) => {
    setConnections(prev => prev.map(p => 
      p.id === platformId ? { ...p, connected: false, lastSync: undefined } : p
    ));
    toast({
      title: "Disconnected",
      description: `Platform has been disconnected.`,
    });
  };

  const handleSync = (platformId: string) => {
    toast({
      title: "Syncing...",
      description: "Fetching latest device states.",
    });
    setConnections(prev => prev.map(p => 
      p.id === platformId ? { ...p, lastSync: new Date().toISOString() } : p
    ));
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

  return (
    <AppLayout>
      <div className="space-y-6 animate-slide-up">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-foreground">Settings</h1>
          <p className="text-muted-foreground">Manage your account and connected platforms</p>
        </div>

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
                  <LinkIcon className="h-6 w-6" />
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
                      >
                        <RefreshCw className="h-4 w-4 mr-1" />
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
                  ) : (
                    <Button 
                      size="sm"
                      onClick={() => handleConnect(platform.id)}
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
