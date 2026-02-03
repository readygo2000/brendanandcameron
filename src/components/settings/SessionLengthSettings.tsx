import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAppSettings } from "@/hooks/useAppSettings";
import { useToast } from "@/hooks/use-toast";
import { Clock, Loader2 } from "lucide-react";

interface SessionLengthSettingsProps {
  embedded?: boolean;
}

export function SessionLengthSettings({ embedded = false }: SessionLengthSettingsProps) {
  const { settings, updateSetting, loading } = useAppSettings();
  const [value, setValue] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const displayValue = value || String(settings.session_length_days);

  const handleSave = async () => {
    const numValue = parseInt(value || displayValue, 10);
    
    if (isNaN(numValue) || numValue < 1 || numValue > 30) {
      toast({
        title: "Invalid Value",
        description: "Session length must be between 1 and 30 days",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    const result = await updateSetting('session_length_days', numValue);
    setSaving(false);

    if (result.success) {
      setValue("");
      toast({
        title: "Setting Updated",
        description: `Session length set to ${numValue} days. New sessions will use this duration.`,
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
          <Label htmlFor="session-length">Days (1-30)</Label>
          <Input
            id="session-length"
            type="number"
            min={1}
            max={30}
            value={value || displayValue}
            onChange={(e) => setValue(e.target.value)}
            placeholder="5"
          />
        </div>
        <Button 
          onClick={handleSave} 
          disabled={saving || (!value && displayValue === String(settings.session_length_days))}
        >
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Current: {settings.session_length_days} days. Users will stay logged in for this duration.
      </p>
    </div>
  );

  if (embedded) {
    return (
      <div className="space-y-2 rounded-lg border p-3 bg-muted/30">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-primary" />
          <span className="font-medium text-sm">Session Length</span>
        </div>
        {content}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-primary" />
          <CardTitle>Session Length</CardTitle>
        </div>
        <CardDescription>
          Set how long users stay logged in before needing to re-authenticate
        </CardDescription>
      </CardHeader>
      <CardContent>
        {content}
      </CardContent>
    </Card>
  );
}
