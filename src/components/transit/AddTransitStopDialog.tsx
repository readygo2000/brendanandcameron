import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TransitStop } from "@/hooks/useTransitStops";
import { Bus, Train } from "lucide-react";

const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  transit_type: z.enum(["bus", "rail"]),
  stop_id: z.string().min(1, "Stop ID is required"),
  route_id: z.string().min(1, "Route ID is required"),
  route_name: z.string().optional(),
  direction: z.string().min(1, "Direction is required"),
  destination: z.string().optional(),
  walking_time_minutes: z.coerce.number<string | number>().min(0).max(60),
  google_maps_url: z.string().url().optional().or(z.literal("")),
  schedule_url: z.string().url().optional().or(z.literal("")),
  default_for_new_users: z.boolean().default(false),
});

type FormValues = z.infer<typeof formSchema>;

interface AddTransitStopDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: Omit<TransitStop, 'id' | 'created_at' | 'updated_at' | 'sort_order'> & { default_for_new_users: boolean }) => void;
  editingStop?: (TransitStop & { default_for_new_users?: boolean }) | null;
  isPending?: boolean;
}

export function AddTransitStopDialog({
  open,
  onOpenChange,
  onSubmit,
  editingStop,
  isPending,
}: AddTransitStopDialogProps) {
  const form = useForm<z.input<typeof formSchema>, unknown, FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      transit_type: "bus",
      stop_id: "",
      route_id: "",
      route_name: "",
      direction: "",
      destination: "",
      walking_time_minutes: 5,
      google_maps_url: "",
      schedule_url: "",
      default_for_new_users: false,
    },
  });

  // Reset form when editingStop changes or dialog opens/closes
  useEffect(() => {
    if (open) {
      if (editingStop) {
        form.reset({
          name: editingStop.name,
          transit_type: editingStop.transit_type,
          stop_id: editingStop.stop_id,
          route_id: editingStop.route_id,
          route_name: editingStop.route_name || "",
          direction: editingStop.direction,
          destination: editingStop.destination || "",
          walking_time_minutes: editingStop.walking_time_minutes,
          google_maps_url: editingStop.google_maps_url || "",
          schedule_url: editingStop.schedule_url || "",
          default_for_new_users: editingStop.default_for_new_users || false,
        });
      } else {
        form.reset({
          name: "",
          transit_type: "bus",
          stop_id: "",
          route_id: "",
          route_name: "",
          direction: "",
          destination: "",
          walking_time_minutes: 5,
          google_maps_url: "",
          schedule_url: "",
          default_for_new_users: false,
        });
      }
    }
  }, [open, editingStop, form]);

  const handleSubmit = (values: FormValues) => {
    onSubmit({
      name: values.name,
      transit_type: values.transit_type,
      stop_id: values.stop_id,
      route_id: values.route_id,
      direction: values.direction,
      walking_time_minutes: values.walking_time_minutes,
      route_name: values.route_name || null,
      destination: values.destination || null,
      google_maps_url: values.google_maps_url || null,
      schedule_url: values.schedule_url || null,
      default_for_new_users: values.default_for_new_users,
    });
    form.reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editingStop ? "Edit Transit Stop" : "Add Transit Stop"}</DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Display Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Madison & Racine (Eastbound)" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="transit_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Type</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="bus">
                          <div className="flex items-center gap-2">
                            <Bus className="h-4 w-4" />
                            Bus
                          </div>
                        </SelectItem>
                        <SelectItem value="rail">
                          <div className="flex items-center gap-2">
                            <Train className="h-4 w-4" />
                            Rail
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="walking_time_minutes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Walk Time (min)</FormLabel>
                    <FormControl>
                      <Input type="number" min={0} max={60} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="stop_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Stop ID</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., 436" {...field} />
                    </FormControl>
                    <FormDescription className="text-xs">
                      CTA stop identifier
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="route_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Route ID</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., 20" {...field} />
                    </FormControl>
                    <FormDescription className="text-xs">
                      Bus route # or rail line code
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="route_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Route Name (optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Madison" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="direction"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Direction</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Eastbound" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="destination"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Destination (optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Michigan Ave" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="google_maps_url"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Google Maps URL (optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="https://maps.google.com/..." {...field} />
                  </FormControl>
                  <FormDescription className="text-xs">
                    Walking directions from 1223 W. Cottage Place
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="schedule_url"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Schedule URL (optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="https://www.transitchicago.com/..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="default_for_new_users"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2 space-y-0">
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <Label className="text-sm cursor-pointer">
                    Default favorite for new users
                  </Label>
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {editingStop ? "Save Changes" : "Add Stop"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
