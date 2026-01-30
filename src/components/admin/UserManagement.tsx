import { useState, useEffect } from "react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { 
  UserCheck, 
  UserX, 
  Shield, 
  ShieldOff, 
  Loader2,
  Users,
  Clock,
  CalendarIcon,
  X
} from "lucide-react";
import { cn } from "@/lib/utils";

interface UserProfile {
  id: string;
  user_id: string;
  email: string;
  approved: boolean;
  created_at: string;
  access_expires_at: string | null;
  roles?: string[];
}

export function UserManagement() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [pendingApprovals, setPendingApprovals] = useState<Record<string, Date | undefined>>({});
  const { toast } = useToast();

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!session?.access_token) {
      throw new Error("Not authenticated");
    }
    return { Authorization: `Bearer ${session.access_token}` };
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsers();
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const { data, error } = await supabase.functions.invoke('admin-users', {
        body: { action: 'list_all' },
        headers,
      });

      if (error) throw error;
      if (!data.success) throw new Error(data.error);

      setUsers(data.users || []);
    } catch (error) {
      console.error('Error fetching users:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to fetch users",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (
    action: string, 
    userId: string, 
    userName: string,
    accessExpiresAt?: string | null
  ) => {
    setActionLoading(`${action}-${userId}`);
    try {
      const headers = await getAuthHeaders();
      const { data, error } = await supabase.functions.invoke('admin-users', {
        body: { action, userId, accessExpiresAt },
        headers,
      });

      if (error) throw error;
      if (!data.success) throw new Error(data.error);

      toast({
        title: "Success",
        description: data.message,
      });
      
      // Clear pending approval date
      setPendingApprovals(prev => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      
      await fetchUsers();
    } catch (error) {
      console.error('Action error:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Action failed",
        variant: "destructive",
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleApproveWithExpiration = (userId: string, email: string) => {
    const expirationDate = pendingApprovals[userId];
    const accessExpiresAt = expirationDate ? expirationDate.toISOString() : null;
    handleAction('approve', userId, email, accessExpiresAt);
  };

  const isAccessExpired = (expiresAt: string | null) => {
    if (!expiresAt) return false;
    return new Date(expiresAt) < new Date();
  };

  const pendingUsers = users.filter(u => !u.approved);
  const approvedUsers = users.filter(u => u.approved);

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Pending Approvals */}
      <Card className={cn(pendingUsers.length > 0 && "border-device-lights/50")}>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-device-lights" />
            <CardTitle>Pending Approvals</CardTitle>
            {pendingUsers.length > 0 && (
              <Badge variant="secondary" className="bg-device-lights/10 text-device-lights">
                {pendingUsers.length}
              </Badge>
            )}
          </div>
          <CardDescription>New users waiting for approval</CardDescription>
        </CardHeader>
        <CardContent>
          {pendingUsers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No pending approvals</p>
          ) : (
            <div className="space-y-4">
              {pendingUsers.map((user) => {
                const selectedDate = pendingApprovals[user.user_id];
                return (
                  <div
                    key={user.id}
                    className="flex flex-col gap-3 rounded-lg border p-4 bg-device-lights/5"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-foreground">{user.email}</p>
                        <p className="text-xs text-muted-foreground">
                          Signed up: {new Date(user.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Date Picker */}
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            className={cn(
                              "justify-start text-left font-normal",
                              !selectedDate && "text-muted-foreground"
                            )}
                          >
                            <CalendarIcon className="h-4 w-4 mr-2" />
                            {selectedDate ? format(selectedDate, "PPP") : "Set end date (optional)"}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={selectedDate}
                            onSelect={(date) => 
                              setPendingApprovals(prev => ({ ...prev, [user.user_id]: date }))
                            }
                            disabled={(date) => date < new Date()}
                            initialFocus
                            className="p-3 pointer-events-auto"
                          />
                        </PopoverContent>
                      </Popover>
                      
                      {selectedDate && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => 
                            setPendingApprovals(prev => {
                              const next = { ...prev };
                              delete next[user.user_id];
                              return next;
                            })
                          }
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}

                      <Button
                        size="sm"
                        onClick={() => handleApproveWithExpiration(user.user_id, user.email)}
                        disabled={actionLoading === `approve-${user.user_id}`}
                      >
                        {actionLoading === `approve-${user.user_id}` ? (
                          <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                        ) : (
                          <UserCheck className="h-4 w-4 mr-1" />
                        )}
                        Approve
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* All Users */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            <CardTitle>All Users</CardTitle>
            <Badge variant="outline">{approvedUsers.length} approved</Badge>
          </div>
          <CardDescription>Manage user access and roles</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {approvedUsers.map((user) => {
              const isAdmin = user.roles?.includes('admin');
              const expired = isAccessExpired(user.access_expires_at);
              
              return (
                <div
                  key={user.id}
                  className={cn(
                    "flex flex-col gap-3 rounded-lg border p-3",
                    expired && "bg-destructive/5 border-destructive/30"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-medium text-foreground">{user.email}</p>
                          {isAdmin && (
                            <Badge className="bg-primary/10 text-primary border-primary/20">
                              <Shield className="h-3 w-3 mr-1" />
                              Admin
                            </Badge>
                          )}
                          {expired && (
                            <Badge variant="destructive">
                              <Clock className="h-3 w-3 mr-1" />
                              Expired
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                          <span>Member since {new Date(user.created_at).toLocaleDateString()}</span>
                          {user.access_expires_at && (
                            <span className={cn(expired && "text-destructive")}>
                              • Access {expired ? "expired" : "expires"}: {new Date(user.access_expires_at).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex flex-wrap gap-2">
                    {/* Expiration date management */}
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="outline" size="sm">
                          <CalendarIcon className="h-4 w-4 mr-1" />
                          {user.access_expires_at ? "Change" : "Set"} End Date
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={user.access_expires_at ? new Date(user.access_expires_at) : undefined}
                          onSelect={(date) => {
                            if (date) {
                              handleAction('update_expiration', user.user_id, user.email, date.toISOString());
                            }
                          }}
                          disabled={(date) => date < new Date()}
                          initialFocus
                          className="p-3 pointer-events-auto"
                        />
                        {user.access_expires_at && (
                          <div className="p-2 border-t">
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="w-full"
                              onClick={() => handleAction('update_expiration', user.user_id, user.email, null)}
                            >
                              Remove expiration
                            </Button>
                          </div>
                        )}
                      </PopoverContent>
                    </Popover>
                    
                    {isAdmin ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleAction('remove_admin', user.user_id, user.email)}
                        disabled={actionLoading === `remove_admin-${user.user_id}`}
                      >
                        {actionLoading === `remove_admin-${user.user_id}` ? (
                          <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                        ) : (
                          <ShieldOff className="h-4 w-4 mr-1" />
                        )}
                        Remove Admin
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleAction('make_admin', user.user_id, user.email)}
                        disabled={actionLoading === `make_admin-${user.user_id}`}
                      >
                        {actionLoading === `make_admin-${user.user_id}` ? (
                          <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                        ) : (
                          <Shield className="h-4 w-4 mr-1" />
                        )}
                        Make Admin
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => handleAction('revoke', user.user_id, user.email)}
                      disabled={actionLoading === `revoke-${user.user_id}`}
                    >
                      {actionLoading === `revoke-${user.user_id}` ? (
                        <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                      ) : (
                        <UserX className="h-4 w-4 mr-1" />
                      )}
                      Revoke
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
