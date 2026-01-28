import { Clock, Play, Pause } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { mockAutomations } from "@/lib/mockData";

export function ActiveAutomations() {
  const activeAutomations = mockAutomations.filter(a => a.enabled);
  
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Play className="h-5 w-5 text-primary" />
          Active Automations
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {activeAutomations.length === 0 ? (
          <p className="text-sm text-muted-foreground">No active automations</p>
        ) : (
          activeAutomations.map((automation) => (
            <div 
              key={automation.id}
              className="flex items-center justify-between rounded-lg border bg-muted/30 p-3"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                  {automation.trigger.type === "time" ? (
                    <Clock className="h-4 w-4 text-primary" />
                  ) : (
                    <Play className="h-4 w-4 text-primary" />
                  )}
                </div>
                <div>
                  <p className="font-medium text-foreground">{automation.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {automation.trigger.type === "time" 
                      ? `Daily at ${automation.trigger.value}`
                      : "Manual trigger"
                    }
                  </p>
                </div>
              </div>
              <Badge variant="secondary" className="bg-primary/10 text-primary">
                {automation.actions.length} actions
              </Badge>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
