import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, ChevronRight, Calendar } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Automation } from "@/hooks/useAutomations";
import { format } from "date-fns";

interface UpcomingAutomationsProps {
  automations: Automation[];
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

export function UpcomingAutomations({ automations }: UpcomingAutomationsProps) {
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

  if (upcomingAutomations.length === 0) {
    return (
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">Upcoming Automations</h2>
          <button
            onClick={() => navigate("/automations")}
            className="text-sm font-medium text-primary hover:underline"
          >
            View all
          </button>
        </div>
        <Card className="border-border">
          <CardContent className="flex flex-col items-center justify-center py-8 text-center">
            <Calendar className="h-10 w-10 text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No scheduled automations</p>
            <Button
              variant="link"
              className="mt-2"
              onClick={() => navigate("/automations")}
            >
              Create one
            </Button>
          </CardContent>
        </Card>
      </section>
    );
  }

  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-foreground">Upcoming Automations</h2>
        <button
          onClick={() => navigate("/automations")}
          className="text-sm font-medium text-primary hover:underline"
        >
          View all
        </button>
      </div>
      <div className="space-y-3">
        {upcomingAutomations.map(({ automation, nextRun }) => (
          <Card
            key={automation.id}
            className="border-border hover:border-primary/50 transition-colors cursor-pointer"
            onClick={() => navigate("/automations")}
          >
            <CardContent className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                  <Clock className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="font-medium text-foreground">{automation.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {nextRun && format(nextRun, "EEE, MMM d 'at' h:mm a")}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
