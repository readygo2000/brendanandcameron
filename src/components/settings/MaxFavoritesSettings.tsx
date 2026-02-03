import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useToast } from "@/hooks/use-toast";
import { Star, Loader2 } from "lucide-react";

interface MaxFavoritesSettingsProps {
  embedded?: boolean;
}

export function MaxFavoritesSettings({ embedded = false }: MaxFavoritesSettingsProps) {
  const { settings, updateSetting, loading } = useAppSettings();
  const [value, setValue] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  // Initialize value from settings when loaded
  const displayValue = value || String(settings.max_device_favorites);

  const handleSave = async () => {
    const numValue = parseInt(value || displayValue, 10);
    
    if (isNaN(numValue) || numValue < 1 || numValue > 50) {
      toast({
        title: "Invalid Value",
        description: "Maximum favorites must be between 1 and 50",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    const result = await updateSetting('max_device_favorites', numValue);
    setSaving(false);

    if (result.success) {
      setValue("");
      toast({
        title: "Setting Updated",
        description: `Maximum favorites set to ${numValue}`,
      });
    } else {
      toast({
        title: "Error",
        description: "Failed to update setting",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <div className={embedded ? "flex items-center justify-center py-4" : undefined}>
        {!embedded ? (
          <Card>
            <CardContent className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </CardContent>
          </Card>
        ) : (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        )}
      </div>
    );
  }

  const content = (
    <div className="space-y-2">
      <div className="flex items-end gap-3">
        <div className="space-y-2 flex-1 max-w-[200px]">
          <Label htmlFor="max-favorites">Maximum Favorites (1-50)</Label>
          <Input
            id="max-favorites"
            type="number"
            min={1}
            max={50}
            value={value || displayValue}
            onChange={(e) => setValue(e.target.value)}
            placeholder="6"
          />
        </div>
        <Button 
          onClick={handleSave} 
          disabled={saving || (!value && displayValue === String(settings.max_device_favorites))}
        >
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Current limit: {settings.max_device_favorites} devices per user
      </p>
    </div>
  );

  if (embedded) {
    return (
      <div className="space-y-2 rounded-lg border p-3 bg-muted/30">
        <div className="flex items-center gap-2">
          <Star className="h-4 w-4 text-device-lights" />
          <span className="font-medium text-sm">Device Favorites Limit</span>
        </div>
        {content}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Star className="h-5 w-5 text-device-lights" />
          <CardTitle>Device Favorites Limit</CardTitle>
        </div>
        <CardDescription>
          Set the maximum number of devices each user can favorite
        </CardDescription>
      </CardHeader>
      <CardContent>
        {content}
      </CardContent>
    </Card>
  );
}
