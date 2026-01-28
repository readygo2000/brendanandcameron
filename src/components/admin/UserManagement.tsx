import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { 
  UserCheck, 
  UserX, 
  Shield, 
  ShieldOff, 
  Loader2,
  Users,
  Clock
} from "lucide-react";
import { cn } from "@/lib/utils";

interface UserProfile {
  id: string;
  user_id: string;
  email: string;
  approved: boolean;
  created_at: string;
  roles?: string[];
}

export function UserManagement() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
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
    // Delay initial fetch to ensure auth session is available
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

  const handleAction = async (action: string, userId: string, userName: string) => {
    setActionLoading(`${action}-${userId}`);
    try {
      const headers = await getAuthHeaders();
      const { data, error } = await supabase.functions.invoke('admin-users', {
        body: { action, userId },
        headers,
      });

      if (error) throw error;
      if (!data.success) throw new Error(data.error);

      toast({
        title: "Success",
        description: data.message,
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
            <div className="space-y-3">
              {pendingUsers.map((user) => (
                <div
                  key={user.id}
                  className="flex items-center justify-between rounded-lg border p-3 bg-device-lights/5"
                >
                  <div>
                    <p className="font-medium text-foreground">{user.email}</p>
                    <p className="text-xs text-muted-foreground">
                      Signed up: {new Date(user.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => handleAction('approve', user.user_id, user.email)}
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
              ))}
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
              return (
                <div
                  key={user.id}
                  className="flex items-center justify-between rounded-lg border p-3"
                >
                  <div className="flex items-center gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-foreground">{user.email}</p>
                        {isAdmin && (
                          <Badge className="bg-primary/10 text-primary border-primary/20">
                            <Shield className="h-3 w-3 mr-1" />
                            Admin
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Member since {new Date(user.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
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
