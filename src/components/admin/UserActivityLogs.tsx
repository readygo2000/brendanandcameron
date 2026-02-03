import { useState } from "react";
import { format } from "date-fns";
import { useUserActivityLogs, UserActivityLog } from "@/hooks/useUserActivityLogs";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RefreshCw, Search, LogIn, LogOut, Eye, Activity } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface UserActivityLogsProps {
  embedded?: boolean;
}

const activityTypeConfig: Record<string, { label: string; icon: React.ReactNode; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  login: { label: "Login", icon: <LogIn className="h-3 w-3" />, variant: "default" },
  logout: { label: "Logout", icon: <LogOut className="h-3 w-3" />, variant: "secondary" },
  page_view: { label: "Page View", icon: <Eye className="h-3 w-3" />, variant: "outline" },
  action: { label: "Action", icon: <Activity className="h-3 w-3" />, variant: "default" },
};

export function UserActivityLogs({ embedded = false }: UserActivityLogsProps) {
  const { logs, loading, refreshLogs } = useUserActivityLogs();
  const [searchQuery, setSearchQuery] = useState("");
  const [activityFilter, setActivityFilter] = useState<string>("all");

  const getActivityConfig = (type: string) => {
    return activityTypeConfig[type] || { 
      label: type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()), 
      icon: <Activity className="h-3 w-3" />, 
      variant: "outline" as const 
    };
  };

  const getUserName = (log: UserActivityLog) => {
    if (log.profile?.first_name || log.profile?.last_name) {
      return `${log.profile.first_name || ''} ${log.profile.last_name || ''}`.trim();
    }
    return log.profile?.email || 'Unknown User';
  };

  const getUserInitials = (log: UserActivityLog) => {
    if (log.profile?.first_name && log.profile?.last_name) {
      return `${log.profile.first_name[0]}${log.profile.last_name[0]}`.toUpperCase();
    }
    if (log.profile?.email) {
      return log.profile.email[0].toUpperCase();
    }
    return '?';
  };

  // Get unique activity types for filter
  const activityTypes = [...new Set(logs.map(log => log.activity_type))];

  // Filter logs
  const filteredLogs = logs.filter(log => {
    const matchesSearch = searchQuery === "" || 
      getUserName(log).toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.profile?.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.activity_type.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesActivity = activityFilter === "all" || log.activity_type === activityFilter;
    
    return matchesSearch && matchesActivity;
  });

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded-full" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by user or activity..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8"
          />
        </div>
        <Select value={activityFilter} onValueChange={setActivityFilter}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Filter by activity" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Activities</SelectItem>
            {activityTypes.map(type => (
              <SelectItem key={type} value={type}>
                {getActivityConfig(type).label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="icon" onClick={refreshLogs}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>

      {filteredLogs.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">
          {logs.length === 0 ? "No activity logs yet" : "No logs match your filters"}
        </div>
      ) : (
        <div className="rounded-md border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Activity</TableHead>
                <TableHead>Details</TableHead>
                <TableHead className="text-right">Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLogs.map((log) => {
                const config = getActivityConfig(log.activity_type);
                return (
                  <TableRow key={log.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={log.profile?.avatar_url || undefined} />
                          <AvatarFallback className="text-xs">
                            {getUserInitials(log)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                          <span className="font-medium text-sm">{getUserName(log)}</span>
                          {log.profile?.email && (
                            <span className="text-xs text-muted-foreground">{log.profile.email}</span>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={config.variant} className="gap-1">
                        {config.icon}
                        {config.label}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {log.metadata && Object.keys(log.metadata).length > 0 ? (
                        <span className="text-xs text-muted-foreground">
                          {Object.entries(log.metadata)
                            .map(([key, value]) => `${key}: ${value}`)
                            .join(', ')}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">
                      {format(new Date(log.created_at), "MMM d, h:mm a")}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <p className="text-xs text-muted-foreground text-center">
        Showing {filteredLogs.length} of {logs.length} activity logs (last 100)
      </p>
    </div>
  );
}
