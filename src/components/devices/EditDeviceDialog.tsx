import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDeviceOptions } from "@/hooks/useDeviceOptions";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { getWebhooksFromState } from "@/lib/deviceWebhooks";

interface Device {
  id: string;
  name: string;
  room: string | null;
  device_type: string | null;
  platform: string;
  state: Record<string, unknown>;
  dashboard_visibility?: string;
}

interface EditDeviceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  device: Device | null;
  onDeviceUpdated: () => void;
}

export function EditDeviceDialog({ open, onOpenChange, device, onDeviceUpdated }: EditDeviceDialogProps) {
  const { locations, deviceTypes, smartSystems, loading: optionsLoading } = useDeviceOptions();
  const { toast } = useToast();
  
  const [deviceName, setDeviceName] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("");
  const [selectedType, setSelectedType] = useState("");
  const [selectedSystem, setSelectedSystem] = useState("");
  const [dashboardVisibility, setDashboardVisibility] = useState("none");
  const [webhooks, setWebhooks] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [locationOpen, setLocationOpen] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [systemOpen, setSystemOpen] = useState(false);

  // Populate form when device changes
  useEffect(() => {
    if (device && open) {
      setDeviceName(device.name);
      setSelectedLocation(device.room || "");
      setSelectedType(device.device_type || "");
      setSelectedSystem(device.platform);
      setDashboardVisibility(device.dashboard_visibility || "none");
      
      // Extract webhooks from device state
      const existingWebhooks = getWebhooksFromState(device.state);
      setWebhooks(existingWebhooks);
    }
  }, [device, open]);

  // Reset form when dialog closes
  useEffect(() => {
    if (!open) {
      setDeviceName("");
      setSelectedLocation("");
      setSelectedType("");
      setSelectedSystem("");
      setDashboardVisibility("none");
      setWebhooks({});
    }
  }, [open]);

  // Get webhook fields based on selected device type
  const getWebhookFields = () => {
    switch (selectedType) {
      case "Switch":
      case "Light-On/Off":
        return [
          { key: "webhookOn", label: "Webhook-On" },
          { key: "webhookOff", label: "Webhook-Off" },
        ];
      case "Light-Dimmable":
        return [
          { key: "webhookOff", label: "Webhook-Off (0%)" },
          { key: "webhook25", label: "Webhook-25%" },
          { key: "webhook50", label: "Webhook-50%" },
          { key: "webhook75", label: "Webhook-75%" },
          { key: "webhook100", label: "Webhook-100%" },
        ];
      case "Garage Door":
        return [
          { key: "webhookOpen", label: "Webhook-Open" },
          { key: "webhookClose", label: "Webhook-Close" },
        ];
      case "Litter Box":
        return [
          { key: "webhookRun", label: "Webhook-Run Litter Box" },
        ];
      default:
        return [];
    }
  };

  const handleSave = async () => {
    if (!device) return;
    
    if (!deviceName || !selectedLocation || !selectedType || !selectedSystem) {
      toast({
        title: "Missing Fields",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase
        .from('devices')
        .update({
          name: deviceName,
          room: selectedLocation,
          device_type: selectedType,
          platform: selectedSystem,
          category: getCategoryFromType(selectedType),
          dashboard_visibility: dashboardVisibility,
          state: { webhooks },
          last_updated: new Date().toISOString(),
        })
        .eq('id', device.id);

      if (error) throw error;

      toast({
        title: "Device Updated",
        description: `${deviceName} has been updated successfully`,
      });
      onDeviceUpdated();
      onOpenChange(false);
    } catch (error) {
      console.error('Error updating device:', error);
      toast({
        title: "Error",
        description: "Failed to update device",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const getCategoryFromType = (type: string): string => {
    switch (type) {
      case "Switch":
        return "plugs";
      case "Light-Dimmable":
      case "Light-On/Off":
        return "lights";
      case "Garage Door":
        return "security";
      case "Litter Box":
        return "pet";
      default:
        return "plugs";
    }
  };

  const webhookFields = getWebhookFields();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Device</DialogTitle>
          <DialogDescription>
            Update device settings and webhook URLs
          </DialogDescription>
        </DialogHeader>

        {optionsLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-4 py-4">
            {/* Device Name */}
            <div className="space-y-2">
              <Label htmlFor="deviceName">Device Name</Label>
              <Input
                id="deviceName"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="e.g., Living Room Lamp"
              />
            </div>

            {/* Location */}
            <div className="space-y-2">
              <Label>Location</Label>
              <Popover open={locationOpen} onOpenChange={setLocationOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={locationOpen}
                    className="w-full justify-between"
                  >
                    {selectedLocation || "Select location..."}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search locations..." />
                    <CommandList>
                      <CommandEmpty>No location found.</CommandEmpty>
                      <CommandGroup>
                        {locations.map((loc) => (
                          <CommandItem
                            key={loc.id}
                            value={loc.value}
                            onSelect={() => {
                              setSelectedLocation(loc.value);
                              setLocationOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4",
                                selectedLocation === loc.value ? "opacity-100" : "opacity-0"
                              )}
                            />
                            {loc.value}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {/* Smart System */}
            <div className="space-y-2">
              <Label>Smart System</Label>
              <Popover open={systemOpen} onOpenChange={setSystemOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={systemOpen}
                    className="w-full justify-between"
                  >
                    {selectedSystem || "Select smart system..."}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search systems..." />
                    <CommandList>
                      <CommandEmpty>No system found.</CommandEmpty>
                      <CommandGroup>
                        {smartSystems.map((sys) => (
                          <CommandItem
                            key={sys.id}
                            value={sys.value}
                            onSelect={() => {
                              setSelectedSystem(sys.value);
                              setSystemOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4",
                                selectedSystem === sys.value ? "opacity-100" : "opacity-0"
                              )}
                            />
                            {sys.value}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {/* Device Type */}
            <div className="space-y-2">
              <Label>Type</Label>
              <Popover open={typeOpen} onOpenChange={setTypeOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={typeOpen}
                    className="w-full justify-between"
                  >
                    {selectedType || "Select device type..."}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search types..." />
                    <CommandList>
                      <CommandEmpty>No type found.</CommandEmpty>
                      <CommandGroup>
                        {deviceTypes.map((type) => (
                          <CommandItem
                            key={type.id}
                            value={type.value}
                            onSelect={() => {
                              setSelectedType(type.value);
                              setWebhooks({});
                              setTypeOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4",
                                selectedType === type.value ? "opacity-100" : "opacity-0"
                              )}
                            />
                            {type.value}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {/* Dashboard Visibility */}
            <div className="space-y-2">
              <Label>Dashboard Visibility</Label>
              <Select value={dashboardVisibility} onValueChange={setDashboardVisibility}>
                <SelectTrigger>
                  <SelectValue placeholder="Select visibility..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Hidden (Not on Dashboard)</SelectItem>
                  <SelectItem value="owner">Owner Only (Admins)</SelectItem>
                  <SelectItem value="guests">Guests Only</SelectItem>
                  <SelectItem value="all">All Users</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Control who can see this device on the Dashboard
              </p>
            </div>

            {/* Webhook Fields (dynamic based on type) */}
            {webhookFields.length > 0 && (
              <div className="space-y-3 pt-2 border-t">
                <Label className="text-sm font-medium">Webhook URLs</Label>
                {webhookFields.map((field) => (
                  <div key={field.key} className="space-y-1">
                    <Label htmlFor={field.key} className="text-xs text-muted-foreground">
                      {field.label}
                    </Label>
                    <Input
                      id={field.key}
                      value={webhooks[field.key] || ""}
                      onChange={(e) => setWebhooks(prev => ({ ...prev, [field.key]: e.target.value }))}
                      placeholder="https://..."
                      className="text-sm"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || optionsLoading}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
