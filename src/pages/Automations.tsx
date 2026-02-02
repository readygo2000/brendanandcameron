import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Zap, Search, LayoutGrid, List, Filter } from "lucide-react";
import { Session } from "@supabase/supabase-js";
import { useAutomations, Automation } from "@/hooks/useAutomations";
import { useAuth } from "@/hooks/useAuth";
import { useUserSettings } from "@/hooks/useUserSettings";
import { AutomationDialog } from "@/components/automations/AutomationDialog";
import { AutomationCard } from "@/components/automations/AutomationCard";
import { AutomationListItem } from "@/components/automations/AutomationListItem";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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

export default function Automations() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAutomation, setEditingAutomation] = useState<Automation | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string>("");
  const [typeFilterOpen, setTypeFilterOpen] = useState(false);
  const [expandedAutomationId, setExpandedAutomationId] = useState<string | null>(null);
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
      (selectedType === "quick_action" && automation.is_system_quick_action);
    return matchesSearch && matchesType;
  });

  const automationTypes = [
    { value: "scheduled", label: "Scheduled" },
    { value: "manual", label: "Manual" },
    { value: "quick_action", label: "Quick Actions" },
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
          {isAdmin && (
            <Button className="gap-2" onClick={handleNewAutomation}>
              <Plus className="h-4 w-4" />
              New Automation
            </Button>
          )}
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
            {filteredAutomations.map((automation) => (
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
            {filteredAutomations.map((automation) => (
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
