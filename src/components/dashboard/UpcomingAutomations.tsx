import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, ChevronRight, Calendar } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Automation } from "@/hooks/useAutomations";
import { format } from "date-fns";
import { DashboardSection } from "./DashboardSection";

interface UpcomingAutomationsProps {
  automations: Automation[];
  showReorderControls?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getNextRunTime(automation: Automation): Date | null {
  if (automation.trigger_type !== "scheduled" || !automation.enabled) {
    return null;
  }

  const [hours, minutes] = automation.schedule_time.split(":").map(Number);
  const now = new Date();
  const today = now.getDay();

  // Find the next scheduled day
  for (let i = 0; i < 7; i++) {
    const checkDay = (today + i) % 7;
    if (automation.schedule_days.includes(checkDay)) {
      const nextRun = new Date();
      nextRun.setDate(now.getDate() + i);
      nextRun.setHours(hours, minutes, 0, 0);

      // If it's today but the time has passed, skip to next occurrence
      if (i === 0 && nextRun <= now) {
        continue;
      }
      return nextRun;
    }
  }

  // If we checked all days and none work (time passed today), start from tomorrow
  for (let i = 1; i <= 7; i++) {
    const checkDay = (today + i) % 7;
    if (automation.schedule_days.includes(checkDay)) {
      const nextRun = new Date();
      nextRun.setDate(now.getDate() + i);
      nextRun.setHours(hours, minutes, 0, 0);
      return nextRun;
    }
  }

  return null;
}

export function UpcomingAutomations({ 
  automations,
  showReorderControls,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
}: UpcomingAutomationsProps) {
  const navigate = useNavigate();

  const upcomingAutomations = useMemo(() => {
    const scheduled = automations
      .filter((a) => a.trigger_type === "scheduled" && a.enabled)
      .map((automation) => ({
        automation,
        nextRun: getNextRunTime(automation),
      }))
      .filter((item) => item.nextRun !== null)
      .sort((a, b) => a.nextRun!.getTime() - b.nextRun!.getTime())
      .slice(0, 3);

    return scheduled;
  }, [automations]);

  return (
    <DashboardSection
      title="Upcoming Automations"
      icon={Calendar}
      action={{
        label: "View all",
        onClick: () => navigate("/automations?filter=scheduled"),
      }}
      showDragHandle={showReorderControls}
      onMoveUp={onMoveUp}
      onMoveDown={onMoveDown}
      canMoveUp={canMoveUp}
      canMoveDown={canMoveDown}
    >
      {upcomingAutomations.length === 0 ? (
        <div className="flex items-center justify-center gap-3 py-3 text-center">
          <Calendar className="h-8 w-8 text-muted-foreground" />
          <div className="text-left">
            <p className="text-sm text-muted-foreground">No scheduled automations</p>
            <Button
              variant="link"
              className="h-auto p-0 text-xs"
              onClick={() => navigate("/automations")}
            >
              Create one →
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {upcomingAutomations.map(({ automation, nextRun }) => (
            <div
              key={automation.id}
              className="flex items-center justify-between rounded-md border bg-muted/30 p-2.5 hover:bg-accent/50 transition-colors cursor-pointer"
              onClick={() => navigate("/automations")}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-primary/10">
                  <Clock className="h-4 w-4 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-sm text-foreground truncate">{automation.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {nextRun && format(nextRun, "EEE, MMM d 'at' h:mm a")}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
            </div>
          ))}
        </div>
      )}
    </DashboardSection>
  );
}
