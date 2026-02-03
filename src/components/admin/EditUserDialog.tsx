import { useState, useEffect } from "react";
import { z } from "zod";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Mail, Lock, User, CalendarIcon, X, DoorOpen, Eye } from "lucide-react";
import { cn } from "@/lib/utils";

interface EditUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: {
    id: string;
    user_id: string | null;
    email: string;
    first_name: string | null;
    last_name: string | null;
    is_google_user?: boolean;
    front_door_code?: string | null;
    front_door_code_expires_at?: string | null;
    preview_only?: boolean;
  } | null;
  onUserUpdated: () => void;
}

const nameSchema = z.string().max(100, "Name must be less than 100 characters");
const emailSchema = z.string().email("Please enter a valid email address").max(255);
const passwordSchema = z.string().min(6, "Password must be at least 6 characters").max(128);

export function EditUserDialog({ open, onOpenChange, user, onUserUpdated }: EditUserDialogProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [frontDoorCode, setFrontDoorCode] = useState("");
  const [frontDoorCodeExpires, setFrontDoorCodeExpires] = useState<Date | undefined>();
  const [previewOnly, setPreviewOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (user) {
      setFirstName(user.first_name || "");
      setLastName(user.last_name || "");
      setEmail(user.email || "");
      setPassword("");
      setFrontDoorCode(user.front_door_code || "");
      setFrontDoorCodeExpires(user.front_door_code_expires_at ? new Date(user.front_door_code_expires_at) : undefined);
      setPreviewOnly(user.preview_only || false);
    }
  }, [user]);

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!session?.access_token) {
      throw new Error("Not authenticated");
    }
    return { Authorization: `Bearer ${session.access_token}` };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    // Validate inputs
    try {
      nameSchema.parse(firstName.trim());
      nameSchema.parse(lastName.trim());
      
      // Only validate email/password if changed and user is not Google user
      if (!user.is_google_user && email.trim() !== user.email) {
        emailSchema.parse(email.trim());
      }
      if (!user.is_google_user && password) {
        passwordSchema.parse(password);
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast({
          title: "Validation Error",
          description: error.errors[0].message,
          variant: "destructive",
        });
        return;
      }
    }

    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      
      const updatePayload: Record<string, unknown> = {
        action: "update_user",
        profileId: user.id,
        userId: user.user_id,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        frontDoorCode: frontDoorCode || null,
        frontDoorCodeExpiresAt: frontDoorCodeExpires?.toISOString() || null,
        previewOnly: previewOnly,
      };

      // Only include email/password for non-Google users
      if (!user.is_google_user) {
        if (email.trim() !== user.email) {
          updatePayload.newEmail = email.trim();
        }
        if (password) {
          updatePayload.newPassword = password;
        }
      }

      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: updatePayload,
        headers,
      });

      if (error) throw error;
      if (!data.success) throw new Error(data.error);

      toast({
        title: "User Updated",
        description: data.message || "User information has been updated.",
      });

      onUserUpdated();
      onOpenChange(false);
    } catch (error) {
      console.error("Update user error:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update user",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const isGoogleUser = user?.is_google_user;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Edit User</DialogTitle>
          <DialogDescription>
            Update user information.
            {isGoogleUser && (
              <span className="block mt-1 text-amber-600 dark:text-amber-400">
                This user signed in with Google. Email and password cannot be changed.
              </span>
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="edit-first-name">First Name</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="edit-first-name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="First name"
                  className="pl-10"
                  maxLength={100}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-last-name">Last Name</Label>
              <Input
                id="edit-last-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Last name"
                maxLength={100}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-email">Email</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="edit-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="pl-10"
                disabled={isGoogleUser}
                maxLength={255}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-password">
              New Password
              <span className="text-muted-foreground ml-1 text-xs">(leave blank to keep unchanged)</span>
            </Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="edit-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="New password"
                className="pl-10"
                disabled={isGoogleUser}
                maxLength={128}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-front-door-code">
              Front Door Code
              <span className="text-muted-foreground ml-1 text-xs">(optional, 4 digits)</span>
            </Label>
            <div className="relative">
              <DoorOpen className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="edit-front-door-code"
                value={frontDoorCode}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setFrontDoorCode(value);
                }}
                placeholder="1234"
                className="pl-10 font-mono tracking-widest"
                maxLength={4}
              />
            </div>
          </div>

          {frontDoorCode && (
            <div className="space-y-2">
              <Label>Front Door Code Expiration</Label>
              <div className="flex gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className={cn(
                        "flex-1 justify-start text-left font-normal",
                        !frontDoorCodeExpires && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {frontDoorCodeExpires ? format(frontDoorCodeExpires, "PPP") : "No expiration"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={frontDoorCodeExpires}
                      onSelect={setFrontDoorCodeExpires}
                      disabled={(date) => date < new Date()}
                      initialFocus
                      className="pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
                {frontDoorCodeExpires && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setFrontDoorCodeExpires(undefined)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between rounded-lg border p-3 bg-muted/30">
            <div className="space-y-0.5">
              <Label htmlFor="preview-only" className="flex items-center gap-2 cursor-pointer">
                <Eye className="h-4 w-4 text-muted-foreground" />
                Preview Only
              </Label>
              <p className="text-xs text-muted-foreground">
                User can view but cannot control devices or run automations
              </p>
            </div>
            <Switch
              id="preview-only"
              checked={previewOnly}
              onCheckedChange={setPreviewOnly}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
