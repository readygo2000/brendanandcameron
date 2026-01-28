import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Clock, CalendarDays } from "lucide-react";
import { Session } from "@supabase/supabase-js";

const scheduledEvents = [
  { id: 1, name: "Good Morning", time: "07:00", days: [1, 2, 3, 4, 5], color: "bg-device-lights" },
  { id: 2, name: "Night Routine", time: "22:00", days: [0, 1, 2, 3, 4, 5, 6], color: "bg-primary" },
  { id: 3, name: "Weekend Mode", time: "09:00", days: [0, 6], color: "bg-device-climate" },
];

const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function Schedule() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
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

  const selectedDay = selectedDate?.getDay();
  const todaysEvents = scheduledEvents.filter(event => 
    selectedDay !== undefined && event.days.includes(selectedDay)
  );

  return (
    <AppLayout>
      <div className="space-y-6 animate-slide-up">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-foreground">Schedule</h1>
          <p className="text-muted-foreground">View and manage your automation schedules</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Calendar */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="h-5 w-5 text-primary" />
                Calendar
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={setSelectedDate}
                className="rounded-md border pointer-events-auto"
              />
            </CardContent>
          </Card>

          {/* Day's Schedule */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-primary" />
                {selectedDate?.toLocaleDateString("en-US", { 
                  weekday: "long",
                  month: "long", 
                  day: "numeric" 
                })}
              </CardTitle>
              <CardDescription>
                {todaysEvents.length} scheduled automation{todaysEvents.length !== 1 ? "s" : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {todaysEvents.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No automations scheduled for this day
                </p>
              ) : (
                todaysEvents.map(event => (
                  <div 
                    key={event.id}
                    className="flex items-center gap-3 rounded-lg border bg-muted/30 p-3"
                  >
                    <div className={`h-3 w-3 rounded-full ${event.color}`} />
                    <div className="flex-1">
                      <p className="font-medium text-foreground">{event.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {event.days.map(d => dayNames[d]).join(", ")}
                      </p>
                    </div>
                    <Badge variant="secondary">{event.time}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* All Scheduled Automations */}
        <Card>
          <CardHeader>
            <CardTitle>All Scheduled Automations</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {scheduledEvents.map(event => (
                <div 
                  key={event.id}
                  className="flex items-center gap-4 rounded-lg border p-4"
                >
                  <div className={`h-4 w-4 rounded-full ${event.color}`} />
                  <div className="flex-1">
                    <p className="font-medium text-foreground">{event.name}</p>
                    <div className="flex gap-1 mt-1">
                      {dayNames.map((day, i) => (
                        <span 
                          key={day}
                          className={`text-xs px-1.5 py-0.5 rounded ${
                            event.days.includes(i) 
                              ? "bg-primary/10 text-primary font-medium" 
                              : "text-muted-foreground"
                          }`}
                        >
                          {day}
                        </span>
                      ))}
                    </div>
                  </div>
                  <Badge variant="outline" className="text-lg font-mono">
                    {event.time}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
