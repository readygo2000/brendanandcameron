import { supabase } from "@/integrations/supabase/client";
import { useMemberAccess } from "@/contexts/MemberAccess";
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
  { path: "/guide", label: "Guide", icon: BookOpen },
  { path: "/transit", label: "Transit", icon: Train },
  { path: "/help", label: "Help", icon: HelpCircle },
];

// Secondary nav items in more menu
const secondaryNavItems = [
  { path: "/automations", label: "Automations", icon: Wand2 },
  { path: "/settings", label: "Settings", icon: Settings },
];

export function MobileNav() {
  const member = useMemberAccess();
  const location = useLocation();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);

  const isSecondaryActive = secondaryNavItems.some(item => location.pathname === item.path);

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-card/95 backdrop-blur-md safe-area-bottom">
      <div className="flex items-stretch justify-around">
        {primaryNavItems.filter(item => (!member && !(import.meta.env.VITE_COTTAGE_PRODUCTION === "yes")) || item.path !== "/help").map((item) => {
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
                "relative flex h-8 w-8 items-center justify-center rounded-full transition-all duration-200",
                isActive && "bg-primary/15 scale-110"
              )}>
                <item.icon className={cn("h-5 w-5 transition-transform", isActive && "text-primary")} />
              </div>
              <span className={cn(
                "text-[10px] font-medium tracking-wide transition-all",
                isActive && "text-primary font-semibold"
              )}>
                {item.label}
              </span>
            </button>
          );
        })}

        {/* More Menu */}
        {member ? <button className="text-sm font-semibold" onClick={() => supabase.auth.signOut({scope:"local"})}>Sign out</button> : <Popover open={moreOpen} onOpenChange={setMoreOpen}>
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
                "relative flex h-8 w-8 items-center justify-center rounded-full transition-all duration-200",
                (moreOpen || isSecondaryActive) && "bg-primary/15 scale-110"
              )}>
                <MoreHorizontal className={cn("h-5 w-5", (moreOpen || isSecondaryActive) && "text-primary")} />
              </div>
              <span className={cn(
                "text-[10px] font-medium tracking-wide transition-all",
                (moreOpen || isSecondaryActive) && "text-primary font-semibold"
              )}>
                More
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent 
            side="top" 
            align="end" 
            className="w-48 p-2 rounded-lg border border-border bg-card shadow-lg"
            sideOffset={8}
          >
            <div className="space-y-1">
              {secondaryNavItems.filter(item => !(import.meta.env.VITE_COTTAGE_PRODUCTION === "yes") || item.path === "/settings").map((item) => {
                const isActive = location.pathname === item.path;
                return (
                  <button
                    key={item.path}
                    onClick={() => {
                      navigate(item.path);
                      setMoreOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors touch-target",
                      isActive 
                        ? "bg-primary/10 text-primary" 
                        : "hover:bg-accent hover:text-accent-foreground"
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </div>
            {import.meta.env.VITE_COTTAGE_PRODUCTION === "yes" && <button className="p-3" onClick={() => supabase.auth.signOut({scope:"local"})}>Sign out</button>}
          </PopoverContent>
        </Popover>}
      </div>
    </nav>
  );
}
