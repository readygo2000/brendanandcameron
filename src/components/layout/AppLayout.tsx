import { useMemberAccess } from "@/contexts/MemberAccess";
import { ReactNode, useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { 
  LayoutDashboard, 
  Lightbulb, 
  Wand2, 
  Settings,
  LogOut,
  BookOpen,
  Train,
  HelpCircle,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MobileNav } from "./MobileNav";
import { useIsMobile } from "@/hooks/use-mobile";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { PreviewModeBanner } from "@/components/admin/PreviewModeBanner";
import { usePreviewMode } from "@/contexts/PreviewModeContext";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface AppLayoutProps {
  children: ReactNode;
}

const navItems = [
  { path: "/", label: "Dashboard", icon: LayoutDashboard },
  { path: "/devices", label: "Devices", icon: Lightbulb },
  { path: "/guide", label: "Guide", icon: BookOpen },
  { path: "/transit", label: "Transit", icon: Train },
  { path: "/help", label: "Help", icon: HelpCircle },
  { path: "/automations", label: "Automations", icon: Wand2 },
  { path: "/settings", label: "Settings", icon: Settings },
];

export function AppLayout({ children }: AppLayoutProps) {
  const member = useMemberAccess();
  const location = useLocation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { toast } = useToast();
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Persist sidebar state
  useEffect(() => {
    const saved = localStorage.getItem('sidebar-collapsed');
    if (saved !== null) {
      setIsCollapsed(saved === 'true');
    }
  }, []);

  const toggleCollapsed = () => {
    const newState = !isCollapsed;
    setIsCollapsed(newState);
    localStorage.setItem('sidebar-collapsed', String(newState));
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast({
        title: "Error signing out",
        description: error.message,
        variant: "destructive",
      });
    } else {
      navigate("/auth");
    }
  };

  const NavButton = ({ item, isActive }: { item: typeof navItems[0]; isActive: boolean }) => {
    const button = (
      <Button
        variant={isActive ? "secondary" : "ghost"}
        className={cn(
          "w-full justify-start gap-3 transition-all duration-200 rounded-lg",
          isCollapsed ? "px-3 justify-center" : "px-4",
          isActive 
            ? "bg-accent text-accent-foreground shadow-sm" 
            : "text-sidebar-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground"
        )}
        onClick={() => navigate(item.path)}
      >
        <item.icon className={cn("h-5 w-5 shrink-0", isActive && "text-primary")} />
        {!isCollapsed && <span className="truncate">{item.label}</span>}
      </Button>
    );

    if (isCollapsed) {
      return (
        <Tooltip delayDuration={0}>
          <TooltipTrigger asChild>{button}</TooltipTrigger>
          <TooltipContent side="right" className="font-medium">
            {item.label}
          </TooltipContent>
        </Tooltip>
      );
    }

    return button;
  };

  const { isPreviewMode } = usePreviewMode();

  return (
    <TooltipProvider>
      {!(import.meta.env.VITE_COTTAGE_PRODUCTION === "yes") && <PreviewModeBanner />}
      <div className={cn("min-h-screen bg-background memphis-dots", isPreviewMode && "pt-10")}>
        {/* Desktop Sidebar */}
        {!isMobile && (
          <aside 
            className={cn(
              "fixed left-0 top-0 z-40 h-screen border-r border-border bg-sidebar transition-all duration-300 ease-out",
              isCollapsed ? "w-[72px]" : "w-64"
            )}
          >
            <div className="flex h-full flex-col">
              {/* Logo */}
              <div className={cn(
                "flex items-center gap-3 border-b border-sidebar-border bg-sidebar transition-all duration-300",
                isCollapsed ? "px-3 py-4 justify-center" : "px-5 py-4"
              )}>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg transition-transform hover:scale-105">
                  <img src="/favicon.png" alt="Cottage Control" className="h-10 w-10 object-contain" />
                </div>
                {!isCollapsed && (
                  <div className="min-w-0 animate-in fade-in-0 slide-in-from-left-2 duration-200">
                    <h1 className="font-bold text-base text-sidebar-foreground tracking-tight truncate">
                      Cottage Control
                    </h1>
                    <p className="text-[10px] text-sidebar-foreground/60 tracking-wide">
                      {import.meta.env.VITE_COTTAGE_PRODUCTION === "yes" ? "Home" : "Automation Center"}
                    </p>
                  </div>
                )}
              </div>

              {/* Collapse Toggle */}
              <button
                onClick={toggleCollapsed}
                className={cn(
                  "absolute -right-3 top-20 z-50 flex h-6 w-6 items-center justify-center",
                  "rounded-full border border-border bg-background shadow-sm",
                  "transition-all duration-200 hover:bg-accent hover:scale-110"
                )}
              >
                {isCollapsed ? (
                  <ChevronRight className="h-3 w-3" />
                ) : (
                  <ChevronLeft className="h-3 w-3" />
                )}
              </button>

              {/* Navigation */}
              <nav className="flex-1 space-y-1 px-2 py-4 bg-sidebar overflow-y-auto scrollbar-thin">
                {navItems.filter(item => !(import.meta.env.VITE_COTTAGE_PRODUCTION === "yes" && ["/automations","/help"].includes(item.path))).filter(item => !member || !["/help","/automations","/settings"].includes(item.path)).map((item) => {
                  const isActive = location.pathname === item.path;
                  return (
                    <NavButton key={item.path} item={item} isActive={isActive} />
                  );
                })}
              </nav>

              {/* Logout */}
              <div className="border-t border-sidebar-border p-2">
                {isCollapsed ? (
                  <Tooltip delayDuration={0}>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        className="w-full justify-center px-3 text-sidebar-foreground hover:bg-destructive/20 hover:text-destructive transition-colors rounded-lg"
                        onClick={handleLogout}
                      >
                        <LogOut className="h-5 w-5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="font-medium">
                      Sign Out
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-3 px-4 text-sidebar-foreground hover:bg-destructive/20 hover:text-destructive transition-colors rounded-lg"
                    onClick={handleLogout}
                  >
                    <LogOut className="h-5 w-5" />
                    Sign Out
                  </Button>
                )}
              </div>
            </div>
          </aside>
        )}

        {/* Main Content */}
        <main className={cn(
          "min-h-screen transition-all duration-300",
          !isMobile && (isCollapsed ? "ml-[72px]" : "ml-64"),
          isMobile && "pb-20"
        )}>
          <div className="container mx-auto max-w-6xl px-3 py-3 sm:px-4 sm:py-4">
            <div className="rounded-lg border border-border bg-card/95 backdrop-blur-sm shadow-sm p-3 sm:p-5 page-enter">
              {children}
            </div>
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        {isMobile && <MobileNav />}
      </div>
    </TooltipProvider>
  );
}
