import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Plus, Zap, Search, LayoutGrid, List, Filter, CalendarDays, Clock } from "lucide-react";
import { Session } from "@supabase/supabase-js";
import { useAutomations, Automation } from "@/hooks/useAutomations";
import { useAuth } from "@/hooks/useAuth";
import { useUserSettings } from "@/hooks/useUserSettings";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { AutomationDialog } from "@/components/automations/AutomationDialog";
import { AutomationCard } from "@/components/automations/AutomationCard";
import { AutomationListItem } from "@/components/automations/AutomationListItem";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const formatTime = (time: string): string => {
  const [hours, minutes] = time.split(':');
  const h = parseInt(hours, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${minutes} ${ampm}`;
};

export default function Automations() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAutomation, setEditingAutomation] = useState<Automation | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string>(() => {
    return searchParams.get("filter") || "";
  });

  // Clear filter param from URL after reading it
  useEffect(() => {
    if (searchParams.has("filter")) {
      setSearchParams({}, { replace: true });
    }
  }, []);
  const [typeFilterOpen, setTypeFilterOpen] = useState(false);
  const [expandedAutomationId, setExpandedAutomationId] = useState<string | null>(null);
  const [calendarDate, setCalendarDate] = useState<Date | undefined>(new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const navigate = useNavigate();
  const { isAdmin } = useAuth();

  const { 
    automations, 
    loading: automationsLoading, 
    createAutomation, 
    updateAutomation, 
    deleteAutomation, 
    toggleAutomation 
  } = useAutomations();

  const { settings: userSettings, updateDeviceViewMode } = useUserSettings(session?.user?.id);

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

  const handleViewModeChange = (value: string) => {
    if (value === "tile" || value === "list") {
      updateDeviceViewMode(value);
    }
  };

  const handleNewAutomation = () => {
    setEditingAutomation(null);
    setDialogOpen(true);
  };

  const handleEditAutomation = (automation: Automation) => {
    setEditingAutomation(automation);
    setDialogOpen(true);
  };

  const handleSaveAutomation = async (data: Omit<Automation, 'id' | 'created_by' | 'created_at' | 'updated_at'>) => {
    if (editingAutomation) {
      await updateAutomation(editingAutomation.id, data);
    } else {
      await createAutomation(data);
    }
  };

  const handleConfirmDelete = async () => {
    if (deleteId) {
      await deleteAutomation(deleteId);
      setDeleteId(null);
    }
  };

  // Filter automations
  const filteredAutomations = automations.filter(automation => {
    const matchesSearch = automation.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = !selectedType || 
      (selectedType === "scheduled" && automation.trigger_type === "scheduled") ||
      (selectedType === "manual" && automation.trigger_type === "manual") ||
      (selectedType === "default" && automation.default_for_new_users);
    return matchesSearch && matchesType;
  });

  // Pagination
  const pagination = usePagination(filteredAutomations, { initialPageSize: 10 });

  // Get scheduled automations for selected calendar date
  const scheduledAutomations = automations.filter(a => a.trigger_type === 'scheduled');
  const selectedDay = calendarDate?.getDay();
  const daySchedule = scheduledAutomations.filter(automation => 
    selectedDay !== undefined && automation.schedule_days.includes(selectedDay) && automation.enabled
  ).sort((a, b) => a.schedule_time.localeCompare(b.schedule_time));

  const automationTypes = [
    { value: "scheduled", label: "Scheduled" },
    { value: "manual", label: "Manual" },
    { value: "default", label: "Default Shortcuts" },
  ];

  if (loading || automationsLoading) {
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
            <p className="text-muted-foreground">
              {isAdmin 
                ? "Create and manage device automations" 
                : "View device automations"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* Schedule Calendar Popover */}
            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="gap-2">
                  <CalendarDays className="h-4 w-4" />
                  <span className="hidden sm:inline">Schedule</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <div className="flex flex-col sm:flex-row">
                  <Calendar
                    mode="single"
                    selected={calendarDate}
                    onSelect={setCalendarDate}
                    className="pointer-events-auto border-b sm:border-b-0 sm:border-r"
                  />
                  <div className="p-4 w-full sm:w-64">
                    <div className="flex items-center gap-2 mb-3">
                      <Clock className="h-4 w-4 text-primary" />
                      <span className="font-medium text-sm">
                        {calendarDate ? format(calendarDate, "EEEE, MMM d") : "Select a day"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-3">
                      {daySchedule.length} scheduled automation{daySchedule.length !== 1 ? "s" : ""} (Central Time)
                    </p>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {daySchedule.length === 0 ? (
                        <p className="text-sm text-muted-foreground text-center py-4">
                          No automations scheduled
                        </p>
                      ) : (
                        daySchedule.map(automation => (
                          <div 
                            key={automation.id}
                            className="flex items-center justify-between gap-2 p-2 rounded-md bg-muted/50 text-sm"
                          >
                            <span className="truncate font-medium">{automation.name}</span>
                            <Badge variant="secondary" className="shrink-0 font-mono text-xs">
                              {formatTime(automation.schedule_time)}
                            </Badge>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            {isAdmin && (
              <Button className="gap-2" onClick={handleNewAutomation}>
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New Automation</span>
              </Button>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search automations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="flex gap-3 items-center">
            {/* View Toggle */}
            <ToggleGroup 
              type="single" 
              value={userSettings.device_view_mode} 
              onValueChange={handleViewModeChange}
              className="border rounded-md"
            >
              <ToggleGroupItem value="tile" aria-label="Tile view" className="h-9 px-3">
                <LayoutGrid className="h-4 w-4" />
              </ToggleGroupItem>
              <ToggleGroupItem value="list" aria-label="List view" className="h-9 px-3">
                <List className="h-4 w-4" />
              </ToggleGroupItem>
            </ToggleGroup>

            {/* Type Filter */}
            <Popover open={typeFilterOpen} onOpenChange={setTypeFilterOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-[160px] justify-between">
                  {selectedType ? automationTypes.find(t => t.value === selectedType)?.label : "All Types"}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[200px] p-0">
                <Command>
                  <CommandInput placeholder="Search types..." />
                  <CommandList>
                    <CommandEmpty>No type found.</CommandEmpty>
                    <CommandGroup>
                      <CommandItem
                        value=""
                        onSelect={() => {
                          setSelectedType("");
                          setTypeFilterOpen(false);
                        }}
                      >
                        <Check className={cn("mr-2 h-4 w-4", !selectedType ? "opacity-100" : "opacity-0")} />
                        All Types
                      </CommandItem>
                      {automationTypes.map((type) => (
                        <CommandItem
                          key={type.value}
                          value={type.value}
                          onSelect={() => {
                            setSelectedType(type.value);
                            setTypeFilterOpen(false);
                          }}
                        >
                          <Check className={cn("mr-2 h-4 w-4", selectedType === type.value ? "opacity-100" : "opacity-0")} />
                          {type.label}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Automation List */}
        {filteredAutomations.length === 0 ? (
          <Card className="border-dashed border-2 bg-muted/30">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              {automations.length === 0 ? (
                <>
                  <Zap className="h-12 w-12 text-primary/50 mb-4" />
                  <h3 className="text-lg font-medium text-foreground">No Automations Yet</h3>
                  <p className="text-muted-foreground max-w-sm mt-1">
                    {isAdmin 
                      ? "Create scheduled or manual automations to control multiple devices."
                      : "No automations have been created yet. Ask an admin to set some up."}
                  </p>
                  {isAdmin && (
                    <Button className="mt-4 gap-2" onClick={handleNewAutomation}>
                      <Plus className="h-4 w-4" />
                      Create Your First Automation
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <Filter className="h-12 w-12 text-muted-foreground/50 mb-4" />
                  <h3 className="text-lg font-medium text-foreground">No automations found</h3>
                  <p className="text-muted-foreground">Try adjusting your filters</p>
                </>
              )}
            </CardContent>
          </Card>
        ) : userSettings.device_view_mode === "list" ? (
          <div className="space-y-2">
            {pagination.paginatedItems.map((automation) => (
              <AutomationListItem
                key={automation.id}
                automation={automation}
                isAdmin={isAdmin}
                onEdit={handleEditAutomation}
                onDelete={setDeleteId}
                onToggle={toggleAutomation}
                onExpand={() => setExpandedAutomationId(expandedAutomationId === automation.id ? null : automation.id)}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {pagination.paginatedItems.map((automation) => (
              <AutomationCard
                key={automation.id}
                automation={automation}
                isAdmin={isAdmin}
                onEdit={handleEditAutomation}
                onDelete={setDeleteId}
                onToggle={toggleAutomation}
              />
            ))}
          </div>
        )}

        {/* Pagination Controls */}
        {filteredAutomations.length > 0 && (
          <PaginationControls
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            startIndex={pagination.startIndex}
            endIndex={pagination.endIndex}
            pageSize={pagination.pageSize}
            pageSizeOptions={pagination.pageSizeOptions}
            canGoNext={pagination.canGoNext}
            canGoPrev={pagination.canGoPrev}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            onNextPage={pagination.nextPage}
            onPrevPage={pagination.prevPage}
            onFirstPage={pagination.goToFirstPage}
            onLastPage={pagination.goToLastPage}
          />
        )}
      </div>

      {/* Automation Dialog - Only for admins */}
      {isAdmin && (
        <AutomationDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          onSave={handleSaveAutomation}
          automation={editingAutomation}
        />
      )}

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Automation</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this automation? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
