import { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronUp, ChevronDown } from "lucide-react";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface DashboardSectionProps {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
  action?: {
    label: string;
    onClick: () => void;
  };
  badge?: ReactNode;
  showDragHandle?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  className?: string;
}

export function DashboardSection({
  title,
  icon: Icon,
  children,
  action,
  badge,
  showDragHandle,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  className,
}: DashboardSectionProps) {
  return (
    <Card className={cn("card-interactive", className)}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {showDragHandle && (
              <div className="flex flex-col gap-0.5 shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 touch-target"
                  onClick={onMoveUp}
                  disabled={!canMoveUp}
                >
                  <ChevronUp className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 touch-target"
                  onClick={onMoveDown}
                  disabled={!canMoveDown}
                >
                  <ChevronDown className="h-3 w-3" />
                </Button>
              </div>
            )}
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg truncate">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-primary/10 border border-primary/20">
                <Icon className="h-4 w-4 text-primary" />
              </div>
              <span className="truncate">{title}</span>
            </CardTitle>
            {badge && <div className="shrink-0">{badge}</div>}
          </div>
          {action && (
            <Button
              variant="ghost"
              size="sm"
              onClick={action.onClick}
              className="text-primary hover:text-primary/80 shrink-0 text-xs"
            >
              {action.label}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
