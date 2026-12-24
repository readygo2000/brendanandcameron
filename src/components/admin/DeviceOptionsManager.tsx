import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDeviceOptions, DeviceOption } from "@/hooks/useDeviceOptions";
import { useToast } from "@/hooks/use-toast";
import { Plus, X, Loader2, MapPin, Cpu, Zap } from "lucide-react";

interface DeviceOptionsManagerProps {
  embedded?: boolean;
}

export function DeviceOptionsManager({ embedded = false }: DeviceOptionsManagerProps) {
  const { locations, deviceTypes, smartSystems, loading, addOption, deleteOption } = useDeviceOptions();
  const { toast } = useToast();
  
  const [newLocation, setNewLocation] = useState("");
  const [newType, setNewType] = useState("");
  const [newSystem, setNewSystem] = useState("");
  const [addingLocation, setAddingLocation] = useState(false);
  const [addingType, setAddingType] = useState(false);
  const [addingSystem, setAddingSystem] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleAdd = async (optionType: string, value: string, setAdding: (v: boolean) => void, clearInput: () => void) => {
    if (!value.trim()) {
      toast({
        title: "Error",
        description: "Please enter a value",
        variant: "destructive",
      });
      return;
    }

    setAdding(true);
    try {
      await addOption(optionType, value.trim());
      clearInput();
      toast({
        title: "Added",
        description: `"${value}" has been added`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to add option",
        variant: "destructive",
      });
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (id: string, value: string) => {
    setDeletingId(id);
    try {
      await deleteOption(id);
      toast({
        title: "Deleted",
        description: `"${value}" has been removed`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete option",
        variant: "destructive",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const renderOptionsList = (options: DeviceOption[], optionType: string) => (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => (
        <Badge
          key={opt.id}
          variant="secondary"
          className="flex items-center gap-1 py-1.5 px-3"
        >
          {opt.value}
          <button
            onClick={() => handleDelete(opt.id, opt.value)}
            disabled={deletingId === opt.id}
            className="ml-1 hover:text-destructive transition-colors"
          >
            {deletingId === opt.id ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <X className="h-3 w-3" />
            )}
          </button>
        </Badge>
      ))}
      {options.length === 0 && (
        <p className="text-sm text-muted-foreground">No options configured</p>
      )}
    </div>
  );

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
    <Tabs defaultValue="locations" className="w-full">
      <TabsList className="grid w-full grid-cols-3">
        <TabsTrigger value="locations" className="flex items-center gap-2">
          <MapPin className="h-4 w-4" />
          <span className="hidden sm:inline">Locations</span>
        </TabsTrigger>
        <TabsTrigger value="types" className="flex items-center gap-2">
          <Zap className="h-4 w-4" />
          <span className="hidden sm:inline">Types</span>
        </TabsTrigger>
        <TabsTrigger value="systems" className="flex items-center gap-2">
          <Cpu className="h-4 w-4" />
          <span className="hidden sm:inline">Systems</span>
        </TabsTrigger>
      </TabsList>

      <TabsContent value="locations" className="space-y-4 mt-4">
        <div className="flex gap-2">
          <Input
            placeholder="New location name..."
            value={newLocation}
            onChange={(e) => setNewLocation(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleAdd('location', newLocation, setAddingLocation, () => setNewLocation(""));
              }
            }}
          />
          <Button
            onClick={() => handleAdd('location', newLocation, setAddingLocation, () => setNewLocation(""))}
            disabled={addingLocation}
          >
            {addingLocation ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          </Button>
        </div>
        {renderOptionsList(locations, 'location')}
      </TabsContent>

      <TabsContent value="types" className="space-y-4 mt-4">
        <div className="flex gap-2">
          <Input
            placeholder="New device type..."
            value={newType}
            onChange={(e) => setNewType(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleAdd('device_type', newType, setAddingType, () => setNewType(""));
              }
            }}
          />
          <Button
            onClick={() => handleAdd('device_type', newType, setAddingType, () => setNewType(""))}
            disabled={addingType}
          >
            {addingType ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          </Button>
        </div>
        {renderOptionsList(deviceTypes, 'device_type')}
      </TabsContent>

      <TabsContent value="systems" className="space-y-4 mt-4">
        <div className="flex gap-2">
          <Input
            placeholder="New smart system..."
            value={newSystem}
            onChange={(e) => setNewSystem(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleAdd('smart_system', newSystem, setAddingSystem, () => setNewSystem(""));
              }
            }}
          />
          <Button
            onClick={() => handleAdd('smart_system', newSystem, setAddingSystem, () => setNewSystem(""))}
            disabled={addingSystem}
          >
            {addingSystem ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          </Button>
        </div>
        {renderOptionsList(smartSystems, 'smart_system')}
      </TabsContent>
    </Tabs>
  );

  if (embedded) {
    return (
      <div className="space-y-2">
        <h4 className="font-medium text-sm text-muted-foreground">Device Options</h4>
        {content}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Device Configuration</CardTitle>
        <CardDescription>Manage locations, device types, and smart systems for device setup</CardDescription>
      </CardHeader>
      <CardContent>
        {content}
      </CardContent>
    </Card>
  );
}
