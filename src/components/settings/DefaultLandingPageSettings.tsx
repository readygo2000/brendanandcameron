import { useState, useEffect } from "react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/hooks/use-toast";
import { LayoutDashboard, Lightbulb, Wand2, BookOpen, Train, HelpCircle, Settings } from "lucide-react";

export type LandingPage = "dashboard" | "devices" | "automations" | "guide" | "transit" | "help" | "settings";

const landingPageOptions: { value: LandingPage; label: string; icon: React.ReactNode }[] = [
  { value: "dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
  { value: "devices", label: "Devices", icon: <Lightbulb className="h-4 w-4" /> },
  { value: "automations", label: "Automations", icon: <Wand2 className="h-4 w-4" /> },
  { value: "guide", label: "Guide", icon: <BookOpen className="h-4 w-4" /> },
  { value: "transit", label: "Transit", icon: <Train className="h-4 w-4" /> },
  { value: "help", label: "Help", icon: <HelpCircle className="h-4 w-4" /> },
  { value: "settings", label: "Settings", icon: <Settings className="h-4 w-4" /> },
];

interface DefaultLandingPageSettingsProps {
  userId: string | undefined;
}

export function DefaultLandingPageSettings({ userId }: DefaultLandingPageSettingsProps) {
  const { settings, updateDefaultLandingPage, loading } = useUserSettings(userId);
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  const handleChange = async (value: LandingPage) => {
    if (!userId) return;
    
    setSaving(true);
    const result = await updateDefaultLandingPage(value);
    setSaving(false);
    
    if (result.success) {
      toast({
        title: "Setting saved",
        description: "Your default landing page has been updated.",
      });
    } else {
      toast({
        title: "Error",
        description: result.error || "Failed to save setting",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-between py-2">
        <span className="text-sm text-muted-foreground">Loading...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <Label className="font-medium text-sm">Default Landing Page</Label>
        <p className="text-xs text-muted-foreground">
          Page shown after login
        </p>
      </div>
      <Select
        value={settings.default_landing_page}
        onValueChange={handleChange}
        disabled={saving}
      >
        <SelectTrigger className="w-full sm:w-[160px] h-9 text-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {landingPageOptions.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              <div className="flex items-center gap-2">
                {option.icon}
                <span>{option.label}</span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
