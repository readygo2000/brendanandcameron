import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Zap } from "lucide-react";
import { Session } from "@supabase/supabase-js";
import { useAutomations, Automation } from "@/hooks/useAutomations";
import { useAuth } from "@/hooks/useAuth";
import { AutomationDialog } from "@/components/automations/AutomationDialog";
import { AutomationCard } from "@/components/automations/AutomationCard";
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

        {/* Automation List */}
        {automations.length === 0 ? (
          <Card className="border-dashed border-2 bg-muted/30">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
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
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {automations.map((automation) => (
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
