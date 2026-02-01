import { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { 
  LayoutDashboard, 
  Lightbulb, 
  Wand2, 
  Calendar, 
  Settings,
  LogOut,
  Home,
  BookOpen,
  Train
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MobileNav } from "./MobileNav";
import { useIsMobile } from "@/hooks/use-mobile";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface AppLayoutProps {
  children: ReactNode;
}

const navItems = [
  { path: "/", label: "Dashboard", icon: LayoutDashboard },
  { path: "/devices", label: "Devices", icon: Lightbulb },
  { path: "/automations", label: "Automations", icon: Wand2 },
  { path: "/schedule", label: "Schedule", icon: Calendar },
  { path: "/guide", label: "Guide", icon: BookOpen },
  { path: "/transit", label: "Transit", icon: Train },
  { path: "/settings", label: "Settings", icon: Settings },
];

export function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { toast } = useToast();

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

  return (
    <div className="min-h-screen bg-background memphis-dots">
      {/* Desktop Sidebar */}
      {!isMobile && (
        <aside className="fixed left-0 top-0 z-40 h-screen w-64 border-r-3 border-foreground bg-sidebar">
          <div className="flex h-full flex-col">
            {/* Logo */}
            <div className="flex items-center gap-3 border-b-3 border-foreground px-6 py-5 bg-accent">
              <div className="flex h-12 w-12 items-center justify-center border-3 border-foreground bg-primary shadow-[4px_4px_0px_hsl(var(--foreground))]">
                <Home className="h-6 w-6 text-primary-foreground" />
              </div>
              <div>
                <h1 className="font-black text-lg text-foreground uppercase tracking-tight">Cottage Control</h1>
                <p className="text-xs text-foreground/70 uppercase tracking-wide">Automation Center</p>
              </div>
            </div>

            {/* Navigation */}
            <nav className="flex-1 space-y-2 px-3 py-4 bg-sidebar">
              {navItems.map((item) => {
                const isActive = location.pathname === item.path;
                return (
                  <Button
                    key={item.path}
                    variant={isActive ? "default" : "ghost"}
                    className={cn(
                      "w-full justify-start gap-3 px-4",
                      isActive 
                        ? "bg-secondary text-secondary-foreground" 
                        : "text-sidebar-foreground hover:bg-accent hover:text-accent-foreground border-transparent"
                    )}
                    onClick={() => navigate(item.path)}
                  >
                    <item.icon className="h-5 w-5" />
                    {item.label}
                  </Button>
                );
              })}
            </nav>

            {/* Logout */}
            <div className="border-t-3 border-foreground p-3 bg-destructive/10">
              <Button
                variant="ghost"
                className="w-full justify-start gap-3 px-4 text-sidebar-foreground hover:bg-destructive hover:text-destructive-foreground border-transparent"
                onClick={handleLogout}
              >
                <LogOut className="h-5 w-5" />
                Sign Out
              </Button>
            </div>
          </div>
        </aside>
      )}

      {/* Main Content */}
      <main className={cn(
        "min-h-screen",
        !isMobile && "ml-64",
        isMobile && "pb-20"
      )}>
        <div className="container mx-auto max-w-6xl px-4 py-6">
          {/*
            Content surface: keep the whimsical patterned canvas, but ensure
            all text sits on a high-contrast, solid layer.
          */}
          <div className="border-3 border-foreground bg-card/95 backdrop-blur-sm memphis-shadow p-4 sm:p-6">
            {children}
          </div>
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      {isMobile && <MobileNav />}
    </div>
  );
}
