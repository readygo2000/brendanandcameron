import { useState } from "react";
import { Clock, Power, PowerOff, Sun, RefreshCw, History } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DeviceActionLog, useDeviceActionLogs } from "@/hooks/useDeviceActionLogs";
import { ActionHistoryDialog } from "@/components/devices/ActionHistoryDialog";

interface RecentActionsProps {
  onRepeatAction?: (deviceId: string, actionType: string) => void;
}

const getActionIcon = (actionType: string) => {
  if (actionType.includes('on') || actionType.includes('100') || actionType.includes('open')) {
    return Power;
  }
  if (actionType.includes('off') || actionType.includes('close')) {
    return PowerOff;
  }
  if (actionType.includes('run')) {
    return RefreshCw;
  }
  return Sun;
};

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

const formatTimeAgo = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
};

export function RecentActions({ onRepeatAction }: RecentActionsProps) {
  const { recentActions, loading } = useDeviceActionLogs();
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);

  // Show only the last 3 actions on the dashboard
  const displayedActions = recentActions.slice(0, 3);

  if (loading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Clock className="h-5 w-5 text-primary" />
            Recent Actions
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Clock className="h-5 w-5 text-primary" />
              Recent Actions
            </CardTitle>
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => setHistoryDialogOpen(true)}
              className="text-primary hover:text-primary/80"
            >
              <History className="h-4 w-4 mr-1" />
              View All
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {displayedActions.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No recent actions yet. Control a device to see it here.
            </p>
          ) : (
            displayedActions.map((action) => {
              const ActionIcon = getActionIcon(action.action_type);
              return (
                <div 
                  key={action.id}
                  className="flex items-center justify-between rounded-lg border bg-muted/30 p-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                      <ActionIcon className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">
                        {action.device?.name || 'Unknown Device'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {getActionLabel(action.action_type)} • {formatTimeAgo(action.created_at)}
                      </p>
                    </div>
                  </div>
                  {onRepeatAction && action.device && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onRepeatAction(action.device_id, action.action_type)}
                      className="text-xs"
                    >
                      <RefreshCw className="h-3 w-3 mr-1" />
                      Repeat
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <ActionHistoryDialog
        open={historyDialogOpen}
        onOpenChange={setHistoryDialogOpen}
        filterToCurrentUser={true}
      />
    </>
  );
}
