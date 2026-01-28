import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { mockAutomations } from "@/lib/mockData";
import { Plus, Clock, Zap, Hand, Play, Pause, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Session } from "@supabase/supabase-js";

export default function Automations() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [automations, setAutomations] = useState(mockAutomations);
  const navigate = useNavigate();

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

  const toggleAutomation = (id: string) => {
    setAutomations(prev => prev.map(auto => 
      auto.id === id ? { ...auto, enabled: !auto.enabled } : auto
    ));
  };

  const getTriggerIcon = (type: string) => {
    switch (type) {
      case "time": return Clock;
      case "event": return Zap;
      case "manual": return Hand;
      default: return Play;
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

  return (
    <AppLayout>
      <div className="space-y-6 animate-slide-up">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Automations</h1>
            <p className="text-muted-foreground">Create and manage your smart home automations</p>
          </div>
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            New Automation
          </Button>
        </div>

        {/* Automation List */}
        <div className="space-y-4">
          {automations.map((automation) => {
            const TriggerIcon = getTriggerIcon(automation.trigger.type);
            
            return (
              <Card key={automation.id} className={cn(
                "transition-all hover:shadow-md",
                !automation.enabled && "opacity-60"
              )}>
                <CardContent className="flex items-center gap-4 p-4">
                  {/* Status Indicator */}
                  <div className={cn(
                    "flex h-12 w-12 items-center justify-center rounded-xl",
                    automation.enabled 
                      ? "bg-primary/10 text-primary" 
                      : "bg-muted text-muted-foreground"
                  )}>
                    <TriggerIcon className="h-6 w-6" />
                  </div>

                  {/* Info */}
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-foreground">{automation.name}</h3>
                      <Badge variant="secondary" className="text-xs">
                        {automation.actions.length} action{automation.actions.length !== 1 ? "s" : ""}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {automation.trigger.type === "time" && `Every day at ${automation.trigger.value}`}
                      {automation.trigger.type === "manual" && "Manual trigger"}
                      {automation.trigger.type === "event" && "Event-based trigger"}
                    </p>
                    {automation.lastRun && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Last run: {new Date(automation.lastRun).toLocaleString()}
                      </p>
                    )}
                  </div>

                  {/* Controls */}
                  <div className="flex items-center gap-4">
                    <Switch
                      checked={automation.enabled}
                      onCheckedChange={() => toggleAutomation(automation.id)}
                    />
                    <Button variant="ghost" size="icon">
                      <ChevronRight className="h-5 w-5 text-muted-foreground" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Empty State Hint */}
        <Card className="border-dashed border-2 bg-muted/30">
          <CardContent className="flex flex-col items-center justify-center py-8 text-center">
            <Zap className="h-12 w-12 text-primary/50 mb-4" />
            <h3 className="text-lg font-medium text-foreground">Create Your First Automation</h3>
            <p className="text-muted-foreground max-w-sm mt-1">
              Automate your home by combining triggers, conditions, and actions across all your devices.
            </p>
            <Button className="mt-4 gap-2">
              <Plus className="h-4 w-4" />
              Get Started
            </Button>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
