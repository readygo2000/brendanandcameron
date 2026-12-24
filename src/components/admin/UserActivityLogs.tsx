import { useState, useEffect } from "react";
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
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/ui/pagination-controls";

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

  // Pagination - 5 items per page to fit without scrolling
  const pagination = usePagination<UserActivityLog>(filteredLogs, { 
    initialPageSize: 5,
    pageSizeOptions: [5, 10, 15]
  });

  // Reset pagination when filters change
  useEffect(() => {
    pagination.setPage(1);
  }, [searchQuery, activityFilter]);

  if (loading) {
    return (
      <div className="space-y-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-2 py-1.5">
            <Skeleton className="h-6 w-6 rounded-full" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-14" />
            <Skeleton className="h-3 w-20 ml-auto" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Compact Filters */}
      <div className="flex gap-2 items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-7 h-8 text-sm"
          />
        </div>
        <Select value={activityFilter} onValueChange={setActivityFilter}>
          <SelectTrigger className="w-[120px] h-8 text-xs">
            <SelectValue placeholder="Activity" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {activityTypes.map(type => (
              <SelectItem key={type} value={type}>
                {getActivityConfig(type).label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="icon" onClick={refreshLogs} className="h-8 w-8">
          <RefreshCw className="h-3.5 w-3.5" />
        </Button>
      </div>

      {filteredLogs.length === 0 ? (
        <div className="text-center py-6 text-muted-foreground text-sm">
          {logs.length === 0 ? "No activity logs yet" : "No logs match your filters"}
        </div>
      ) : (
        <div className="rounded-md border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-8 text-xs w-8"></TableHead>
                <TableHead className="h-8 text-xs">User</TableHead>
                <TableHead className="h-8 text-xs">Activity</TableHead>
                <TableHead className="h-8 text-xs hidden sm:table-cell">Details</TableHead>
                <TableHead className="h-8 text-xs text-right">Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagination.paginatedItems.map((log) => {
                const config = getActivityConfig(log.activity_type);
                return (
                  <TableRow key={log.id} className="h-9">
                    <TableCell className="py-1">
                      <Avatar className="h-6 w-6">
                        <AvatarImage src={log.profile?.avatar_url || undefined} />
                        <AvatarFallback className="text-[10px]">
                          {getUserInitials(log)}
                        </AvatarFallback>
                      </Avatar>
                    </TableCell>
                    <TableCell className="py-1">
                      <span className="text-sm font-medium truncate block max-w-[100px]">
                        {getUserName(log).split(' ')[0]}
                      </span>
                    </TableCell>
                    <TableCell className="py-1">
                      <Badge variant={config.variant} className="gap-0.5 text-[10px] px-1.5 py-0">
                        {config.icon}
                        {config.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-1 hidden sm:table-cell">
                      {log.metadata && Object.keys(log.metadata).length > 0 ? (
                        <span className="text-[10px] text-muted-foreground truncate block max-w-[120px]">
                          {Object.entries(log.metadata)
                            .map(([key, value]) => `${key}: ${value}`)
                            .join(', ')}
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="py-1 text-right">
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(log.created_at), "MMM d, h:mm a")}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Compact Pagination */}
      {filteredLogs.length > 0 && (
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={filteredLogs.length}
          startIndex={pagination.startIndex}
          endIndex={pagination.endIndex}
          pageSizeOptions={pagination.pageSizeOptions}
          canGoNext={pagination.canGoNext}
          canGoPrev={pagination.canGoPrev}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
          onNextPage={pagination.nextPage}
          onPrevPage={pagination.prevPage}
          onFirstPage={pagination.goToFirstPage}
          onLastPage={pagination.goToLastPage}
          compact
        />
      )}
    </div>
  );
}
