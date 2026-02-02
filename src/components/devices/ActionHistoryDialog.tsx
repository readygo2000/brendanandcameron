import { useState, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { History, User, Bot } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface ActionLog {
  id: string;
  user_id: string;
  device_id: string;
  action_type: string;
  created_at: string;
  automation_id: string | null;
  performer_name: string | null;
  device?: {
    id: string;
    name: string;
    device_type: string | null;
    room: string | null;
  };
  profile?: {
    first_name: string | null;
    last_name: string | null;
    avatar_url: string | null;
  };
}

interface ActionHistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filterToCurrentUser?: boolean;
}

const getActionLabel = (actionType: string): string => {
  const labels: Record<string, string> = {
    'on': 'Turned On',
    'off': 'Turned Off',
    'open': 'Opened',
    'close': 'Closed',
    'run': 'Run',
    '25': '25% Brightness',
    '50': '50% Brightness',
    '75': '75% Brightness',
    '100': '100% Brightness',
  };
  return labels[actionType] || actionType;
};

export function ActionHistoryDialog({ 
  open, 
  onOpenChange, 
  filterToCurrentUser = true 
}: ActionHistoryDialogProps) {
  const [actions, setActions] = useState<ActionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [showOnlyMyActions, setShowOnlyMyActions] = useState(filterToCurrentUser);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const fetchActions = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);

      let query = supabase
        .from('device_action_logs')
        .select(`
          id,
          user_id,
          device_id,
          action_type,
          created_at,
          automation_id,
          performer_name,
          devices (
            id,
            name,
            device_type,
            room
          )
        `)
        .order('created_at', { ascending: false })
        .limit(100);

      if (showOnlyMyActions) {
        query = query.eq('user_id', user.id);
      }

      const { data, error } = await query;

      if (error) throw error;

      // Fetch profile info for user actions using secure RPC function
      const userIds = [...new Set((data || []).filter(a => !a.automation_id).map(a => a.user_id))];
      
      let profilesMap: Record<string, { first_name: string | null; last_name: string | null; avatar_url: string | null }> = {};
      
      if (userIds.length > 0) {
        const { data: profiles, error: profilesError } = await supabase
          .rpc('get_public_profiles', { user_ids: userIds });
        
        if (!profilesError && profiles) {
          profilesMap = (profiles as { user_id: string; first_name: string | null; last_name: string | null; avatar_url: string | null }[]).reduce((acc, p) => {
            if (p.user_id) {
              acc[p.user_id] = { first_name: p.first_name, last_name: p.last_name, avatar_url: p.avatar_url };
            }
            return acc;
          }, {} as Record<string, { first_name: string | null; last_name: string | null; avatar_url: string | null }>);
        }
      }

      const enrichedActions = (data || []).map(action => ({
        ...action,
        device: action.devices as ActionLog['device'],
        profile: profilesMap[action.user_id],
      }));

      setActions(enrichedActions);
    } catch (error) {
      console.error('Error fetching action history:', error);
    } finally {
      setLoading(false);
    }
  }, [showOnlyMyActions]);

  useEffect(() => {
    if (open) {
      fetchActions();
    }
  }, [open, fetchActions]);

  useEffect(() => {
    setShowOnlyMyActions(filterToCurrentUser);
  }, [filterToCurrentUser]);

  const getPerformerDisplay = (action: ActionLog) => {
    if (action.automation_id) {
      return action.performer_name || 'Automation';
    }
    if (action.profile?.first_name || action.profile?.last_name) {
      return `${action.profile.first_name || ''} ${action.profile.last_name || ''}`.trim();
    }
    // Fallback to performer_name stored in the log
    if (action.performer_name) {
      return action.performer_name;
    }
    return 'Unknown User';
  };

  const getPerformerInitials = (action: ActionLog) => {
    if (action.automation_id) return 'A';
    const first = action.profile?.first_name?.charAt(0) || '';
    const last = action.profile?.last_name?.charAt(0) || '';
    if (first || last) {
      return (first + last).toUpperCase();
    }
    // Fallback to performer_name initials
    if (action.performer_name) {
      const parts = action.performer_name.split(' ');
      const initials = parts.map(p => p.charAt(0)).join('').toUpperCase();
      return initials.slice(0, 2) || '?';
    }
    return '?';
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            Action History
          </DialogTitle>
        </DialogHeader>
        
        <div className="flex items-center justify-between py-2 border-b">
          <div className="flex items-center space-x-2">
            <Switch
              id="filter-my-actions"
              checked={showOnlyMyActions}
              onCheckedChange={setShowOnlyMyActions}
            />
            <Label htmlFor="filter-my-actions" className="text-sm">
              Show only my actions
            </Label>
          </div>
          <span className="text-sm text-muted-foreground">
            {actions.length} action{actions.length !== 1 ? 's' : ''}
          </span>
        </div>

        <ScrollArea className="h-[400px] pr-4">
          {loading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex items-center gap-3 p-3 border rounded-lg">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : actions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <History className="h-12 w-12 text-muted-foreground/50 mb-4" />
              <p className="text-muted-foreground">No action history found</p>
            </div>
          ) : (
            <div className="space-y-2">
              {actions.map((action) => (
                <div 
                  key={action.id}
                  className="flex items-center gap-3 p-3 border rounded-lg hover:bg-muted/50 transition-colors"
                >
                  {action.automation_id ? (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                      <Bot className="h-5 w-5" />
                    </div>
                  ) : (
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={action.profile?.avatar_url || undefined} alt={getPerformerDisplay(action)} />
                      <AvatarFallback className="bg-primary/10 text-primary text-sm">
                        {getPerformerInitials(action)}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-foreground truncate">
                        {action.device?.name || 'Unknown Device'}
                      </p>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        {getActionLabel(action.action_type)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {getPerformerDisplay(action)} • {format(new Date(action.created_at), 'MMM d, yyyy h:mm a')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
