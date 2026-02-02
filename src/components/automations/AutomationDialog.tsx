import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Automation, AutomationAction, TriggerType } from "@/hooks/useAutomations";

interface Device {
  id: string;
  name: string;
  device_type: string | null;
  room: string | null;
}

interface AutomationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (automation: Omit<Automation, 'id' | 'created_by' | 'created_at' | 'updated_at'>) => void;
  automation?: Automation | null;
}

const DAYS_OF_WEEK = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

const getActionsForDeviceType = (deviceType: string | null): { value: string; label: string }[] => {
  switch (deviceType) {
    case 'Switch':
    case 'Light-On/Off':
      return [
        { value: 'on', label: 'Turn On' },
        { value: 'off', label: 'Turn Off' },
      ];
    case 'Light-Dimmable':
      return [
        { value: 'on', label: 'Turn On (100%)' },
        { value: 'off', label: 'Turn Off' },
        { value: '25', label: '25% Brightness' },
        { value: '50', label: '50% Brightness' },
        { value: '75', label: '75% Brightness' },
        { value: '100', label: '100% Brightness' },
      ];
    case 'Garage Door':
      return [
        { value: 'open', label: 'Open' },
        { value: 'close', label: 'Close' },
      ];
    case 'Litter Box':
      return [
        { value: 'run', label: 'Run Litter Box' },
      ];
    default:
      return [
        { value: 'on', label: 'Turn On' },
        { value: 'off', label: 'Turn Off' },
      ];
  }
};

export function AutomationDialog({ open, onOpenChange, onSave, automation }: AutomationDialogProps) {
  const [name, setName] = useState("");
  const [triggerType, setTriggerType] = useState<TriggerType>("scheduled");
  const [scheduleTime, setScheduleTime] = useState("20:00");
  const [scheduleDays, setScheduleDays] = useState<number[]>([]);
  const [actions, setActions] = useState<AutomationAction[]>([]);
  const [defaultForNewUsers, setDefaultForNewUsers] = useState(false);
  const [devices, setDevices] = useState<Device[]>([]);

  useEffect(() => {
    if (open) {
      fetchDevices();
      if (automation) {
        setName(automation.name);
        setTriggerType(automation.trigger_type);
        setScheduleTime(automation.schedule_time);
        setScheduleDays(automation.schedule_days);
        setActions(automation.actions);
        setDefaultForNewUsers(automation.default_for_new_users);
      } else {
        resetForm();
      }
    }
  }, [open, automation]);

  const resetForm = () => {
    setName("");
    setTriggerType("scheduled");
    setScheduleTime("20:00");
    setScheduleDays([]);
    setActions([]);
    setDefaultForNewUsers(false);
  };

  const fetchDevices = async () => {
    const { data, error } = await supabase
      .from('devices')
      .select('id, name, device_type, room')
      .order('name');

    if (!error && data) {
      setDevices(data);
    }
  };

  const toggleDay = (day: number) => {
    setScheduleDays(prev => 
      prev.includes(day) 
        ? prev.filter(d => d !== day)
        : [...prev, day].sort((a, b) => a - b)
    );
  };

  const addAction = () => {
    setActions(prev => [...prev, { deviceId: "", actionType: "" }]);
  };

  const removeAction = (index: number) => {
    setActions(prev => prev.filter((_, i) => i !== index));
  };

  const updateAction = (index: number, field: keyof AutomationAction, value: string) => {
    setActions(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      // Reset action type when device changes
      if (field === 'deviceId') {
        updated[index].actionType = "";
      }
      return updated;
    });
  };

  const getDeviceById = (deviceId: string) => devices.find(d => d.id === deviceId);

  const handleSave = () => {
    if (!name.trim() || actions.length === 0) {
      return;
    }

    // For scheduled automations, require days
    if (triggerType === 'scheduled' && scheduleDays.length === 0) {
      return;
    }

    // Validate all actions have device and action type
    const validActions = actions.filter(a => a.deviceId && a.actionType);
    if (validActions.length === 0) return;

    onSave({
      name: name.trim(),
      enabled: automation?.enabled ?? true,
      trigger_type: triggerType,
      schedule_time: scheduleTime,
      schedule_days: triggerType === 'scheduled' ? scheduleDays : [],
      actions: validActions,
      default_for_new_users: triggerType === 'manual' ? defaultForNewUsers : false,
    });

    onOpenChange(false);
  };

  const isFormValid = () => {
    if (!name.trim() || actions.length === 0) return false;
    if (triggerType === 'scheduled' && scheduleDays.length === 0) return false;
    const validActions = actions.filter(a => a.deviceId && a.actionType);
    return validActions.length > 0;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {automation ? 'Edit Automation' : 'New Automation'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Name */}
          <div className="space-y-2">
            <Label htmlFor="name">Automation Name</Label>
            <Input
              id="name"
              placeholder="e.g., Wind Down"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          {/* Trigger Type */}
          <div className="space-y-3">
            <Label>Trigger Type</Label>
            <RadioGroup
              value={triggerType}
              onValueChange={(value) => setTriggerType(value as TriggerType)}
              className="flex gap-4"
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="scheduled" id="scheduled" />
                <Label htmlFor="scheduled" className="font-normal cursor-pointer">Scheduled</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="manual" id="manual" />
                <Label htmlFor="manual" className="font-normal cursor-pointer">Manual</Label>
              </div>
            </RadioGroup>
          </div>

          {/* Scheduled Options */}
          {triggerType === 'scheduled' && (
            <>
              {/* Schedule Time */}
              <div className="space-y-2">
                <Label htmlFor="time">Time</Label>
                <Input
                  id="time"
                  type="time"
                  value={scheduleTime}
                  onChange={(e) => setScheduleTime(e.target.value)}
                />
              </div>

              {/* Days of Week */}
              <div className="space-y-2">
                <Label>Days</Label>
                <div className="flex flex-wrap gap-2">
                  {DAYS_OF_WEEK.map((day) => (
                    <label
                      key={day.value}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <Checkbox
                        checked={scheduleDays.includes(day.value)}
                        onCheckedChange={() => toggleDay(day.value)}
                      />
                      <span className="text-sm">{day.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Manual Options - Shortcut Settings */}
          {triggerType === 'manual' && (
            <div className="space-y-3 p-4 rounded-lg bg-muted/50 border">
              <Label>Shortcut Settings</Label>
              <p className="text-sm text-muted-foreground">
                Users can add manual automations to their shortcuts for quick one-tap control.
              </p>
              
              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <Checkbox
                    checked={defaultForNewUsers}
                    onCheckedChange={(checked) => setDefaultForNewUsers(checked === true)}
                  />
                  <span className="text-sm">Add to shortcuts by default for new and reactivated users</span>
                </label>
                
                <p className="text-xs text-muted-foreground">
                  {defaultForNewUsers 
                    ? "This automation will automatically appear in shortcuts for new and reactivated users."
                    : "Users can manually add this automation to their personal shortcuts."}
                </p>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Device Actions</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addAction}
                className="gap-1"
              >
                <Plus className="h-4 w-4" />
                Add Action
              </Button>
            </div>

            {actions.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                No actions added yet. Click "Add Action" to get started.
              </p>
            ) : (
              <div className="space-y-3">
                {actions.map((action, index) => {
                  const device = getDeviceById(action.deviceId);
                  const availableActions = getActionsForDeviceType(device?.device_type || null);
                  
                  return (
                    <div key={index} className="flex gap-2 items-start">
                      <div className="flex-1 space-y-2">
                        <Select
                          value={action.deviceId}
                          onValueChange={(value) => updateAction(index, 'deviceId', value)}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select device" />
                          </SelectTrigger>
                          <SelectContent>
                            {devices.map((d) => (
                              <SelectItem key={d.id} value={d.id}>
                                {d.name} {d.room ? `(${d.room})` : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        
                        {action.deviceId && (
                          <Select
                            value={action.actionType}
                            onValueChange={(value) => updateAction(index, 'actionType', value)}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select action" />
                            </SelectTrigger>
                            <SelectContent>
                              {availableActions.map((a) => (
                                <SelectItem key={a.value} value={a.value}>
                                  {a.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeAction(index)}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button 
            onClick={handleSave}
            disabled={!isFormValid()}
          >
            {automation ? 'Save Changes' : 'Create Automation'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
