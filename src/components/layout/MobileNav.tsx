import { useLocation, useNavigate } from "react-router-dom";
import { 
  LayoutDashboard, 
  Lightbulb, 
  Wand2, 
  Calendar, 
  Settings,
  BookOpen
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { path: "/", label: "Home", icon: LayoutDashboard },
  { path: "/devices", label: "Devices", icon: Lightbulb },
  { path: "/automations", label: "Auto", icon: Wand2 },
  { path: "/guide", label: "Guide", icon: BookOpen },
  { path: "/settings", label: "Settings", icon: Settings },
];

export function MobileNav() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t-3 border-foreground bg-card">
      <div className="flex items-center justify-around py-2">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={cn(
                "flex flex-col items-center gap-1 px-3 py-2 transition-all",
                isActive 
                  ? "text-primary scale-110" 
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <div className={cn(
                "p-2 transition-all",
                isActive && "bg-accent border-2 border-foreground shadow-[2px_2px_0px_hsl(var(--foreground))]"
              )}>
                <item.icon className="h-5 w-5" />
              </div>
              <span className="text-xs font-bold uppercase">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
