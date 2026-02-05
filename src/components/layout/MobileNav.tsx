import { useLocation, useNavigate } from "react-router-dom";
import { 
  LayoutDashboard, 
  Lightbulb, 
  Wand2, 
  Settings,
  BookOpen,
  MoreHorizontal,
  Train,
  HelpCircle
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useState } from "react";

// Primary nav items shown in bottom bar
const primaryNavItems = [
  { path: "/", label: "Home", icon: LayoutDashboard },
  { path: "/devices", label: "Devices", icon: Lightbulb },
  { path: "/automations", label: "Actions", icon: Wand2 },
  { path: "/guide", label: "Guide", icon: BookOpen },
];

// Secondary nav items in more menu
const secondaryNavItems = [
  { path: "/transit", label: "Transit", icon: Train },
  { path: "/help", label: "Help", icon: HelpCircle },
  { path: "/settings", label: "Settings", icon: Settings },
];

export function MobileNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);

  const isSecondaryActive = secondaryNavItems.some(item => location.pathname === item.path);

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t-3 border-foreground bg-card glass safe-area-bottom">
      <div className="flex items-stretch justify-around">
        {primaryNavItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={cn(
                "flex flex-1 flex-col items-center gap-1 px-2 py-3 transition-all duration-200 touch-target",
                isActive 
                  ? "text-primary" 
                  : "text-muted-foreground active:text-foreground"
              )}
            >
              <div className={cn(
                "relative flex h-8 w-8 items-center justify-center rounded-lg transition-all duration-200",
                isActive && "bg-accent border-2 border-foreground shadow-[2px_2px_0px_hsl(var(--foreground))] scale-110"
              )}>
                <item.icon className={cn("h-5 w-5 transition-transform", isActive && "scale-105")} />
                {isActive && (
                  <span className="absolute -bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-primary" />
                )}
              </div>
              <span className={cn(
                "text-[10px] font-bold uppercase tracking-wide transition-all",
                isActive && "text-foreground"
              )}>
                {item.label}
              </span>
            </button>
          );
        })}

        {/* More Menu */}
        <Popover open={moreOpen} onOpenChange={setMoreOpen}>
          <PopoverTrigger asChild>
            <button
              className={cn(
                "flex flex-1 flex-col items-center gap-1 px-2 py-3 transition-all duration-200 touch-target",
                (moreOpen || isSecondaryActive) 
                  ? "text-primary" 
                  : "text-muted-foreground active:text-foreground"
              )}
            >
              <div className={cn(
                "relative flex h-8 w-8 items-center justify-center rounded-lg transition-all duration-200",
                (moreOpen || isSecondaryActive) && "bg-accent border-2 border-foreground shadow-[2px_2px_0px_hsl(var(--foreground))] scale-110"
              )}>
                <MoreHorizontal className="h-5 w-5" />
              </div>
              <span className={cn(
                "text-[10px] font-bold uppercase tracking-wide transition-all",
                (moreOpen || isSecondaryActive) && "text-foreground"
              )}>
                More
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent 
            side="top" 
            align="end" 
            className="w-48 p-2 border-3 border-foreground bg-card shadow-[4px_4px_0px_hsl(var(--foreground))]"
            sideOffset={8}
          >
            <div className="space-y-1">
              {secondaryNavItems.map((item) => {
                const isActive = location.pathname === item.path;
                return (
                  <button
                    key={item.path}
                    onClick={() => {
                      navigate(item.path);
                      setMoreOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors touch-target",
                      isActive 
                        ? "bg-secondary text-secondary-foreground" 
                        : "hover:bg-accent hover:text-accent-foreground"
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </nav>
  );
}
