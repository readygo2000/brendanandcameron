import { useState } from "react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { UserPlus, CalendarIcon, Copy, Check, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { z } from "zod";

const createUserSchema = z.object({
  firstName: z.string().min(1, "First name is required").max(50, "First name too long"),
  lastName: z.string().min(1, "Last name is required").max(50, "Last name too long"),
  pin: z.string().regex(/^\d{5}$/, "PIN must be exactly 5 digits"),
});

interface CreateUserDialogProps {
  onUserCreated: () => void;
}

export function CreateUserDialog({ onUserCreated }: CreateUserDialogProps) {
  const [open, setOpen] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [pin, setPin] = useState("");
  const [endDate, setEndDate] = useState<Date | undefined>();
  const [frontDoorCode, setFrontDoorCode] = useState("");
  const [frontDoorCodeExpires, setFrontDoorCodeExpires] = useState<Date | undefined>();
  const [previewOnly, setPreviewOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [createdUser, setCreatedUser] = useState<{
    firstName: string;
    lastName: string;
    pin: string;
    welcomeMessage: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const generatePin = () => {
    const newPin = Math.floor(10000 + Math.random() * 90000).toString();
    setPin(newPin);
  };

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!session?.access_token) {
      throw new Error("Not authenticated");
    }
    return { Authorization: `Bearer ${session.access_token}` };
  };

  const handleCreate = async () => {
    try {
      createUserSchema.parse({ firstName, lastName, pin });
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast({
          title: "Validation Error",
          description: error.issues[0].message,
          variant: "destructive",
        });
        return;
      }
    }

    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const { data, error } = await supabase.functions.invoke('admin-users', {
        body: {
          action: 'create_pending_user',
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          pin,
          accessExpiresAt: endDate?.toISOString() || null,
          frontDoorCode: frontDoorCode || null,
          frontDoorCodeExpiresAt: frontDoorCodeExpires?.toISOString() || null,
          previewOnly,
        },
        headers,
      });

      if (error) throw error;
      if (!data.success) throw new Error(data.error);

      // Generate welcome message
      const welcomeMessage = `You're invited to sign up for Cottage Control. Please visit ${window.location.origin}, click Sign Up, and enter this PIN: ${pin}. If applicable, your front door entry code will be visible when you log in.`;

      setCreatedUser({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        pin,
        welcomeMessage,
      });

      toast({
        title: "User Created",
        description: `${firstName} ${lastName} has been added. Copy the welcome message below.`,
      });
      // Note: onUserCreated will be called when the dialog is closed (handleClose)
    } catch (error) {
      console.error('Create user error:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create user",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (createdUser) {
      await navigator.clipboard.writeText(createdUser.welcomeMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleClose = () => {
    setOpen(false);
    // Refresh the user list after dialog closes (if a user was created)
    if (createdUser) {
      onUserCreated();
    }
    // Reset form after dialog closes
    setTimeout(() => {
      setFirstName("");
      setLastName("");
      setPin("");
      setEndDate(undefined);
      setFrontDoorCode("");
      setFrontDoorCodeExpires(undefined);
      setPreviewOnly(false);
      setCreatedUser(null);
      setCopied(false);
    }, 200);
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      if (!isOpen) handleClose();
      else setOpen(true);
    }}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="h-4 w-4 mr-2" />
          Add New User
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {createdUser ? "User Created!" : "Add New User"}
          </DialogTitle>
          <DialogDescription>
            {createdUser
              ? "Share the welcome message below with the new user."
              : "Create a new user with a PIN. They'll use this PIN to set up their account."}
          </DialogDescription>
        </DialogHeader>

        {createdUser ? (
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/50 p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium">Welcome Message</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleCopy}
                  className="h-8"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-device-security" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <pre className="whitespace-pre-wrap text-sm text-muted-foreground font-mono">
                {createdUser.welcomeMessage}
              </pre>
            </div>
            <Button onClick={handleClose} className="w-full">
              Done
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="firstName">First Name</Label>
                <Input
                  id="firstName"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="John"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last Name</Label>
                <Input
                  id="lastName"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Doe"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="pin">5-Digit PIN</Label>
              <div className="flex gap-2">
                <Input
                  id="pin"
                  value={pin}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, '').slice(0, 5);
                    setPin(value);
                  }}
                  placeholder="12345"
                  maxLength={5}
                  className="font-mono text-lg tracking-widest"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={generatePin}
                >
                  Generate
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Access End Date (Optional)</Label>
              <div className="flex gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "flex-1 justify-start text-left font-normal",
                        !endDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {endDate ? format(endDate, "PPP") : "No end date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={endDate}
                      onSelect={setEndDate}
                      disabled={(date) => date < new Date()}
                      initialFocus
                      className="pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
                {endDate && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEndDate(undefined)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="frontDoorCode">Front Door Code (Optional)</Label>
              <Input
                id="frontDoorCode"
                value={frontDoorCode}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setFrontDoorCode(value);
                }}
                placeholder="1234"
                maxLength={4}
                className="font-mono text-lg tracking-widest"
              />
              <p className="text-xs text-muted-foreground">4-digit code for the front door</p>
            </div>

            {frontDoorCode && (
              <div className="space-y-2">
                <Label>Front Door Code Expiration (Optional)</Label>
                <div className="flex gap-2">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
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

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="space-y-0.5">
                <Label htmlFor="previewOnly" className="font-medium">Preview Only</Label>
                <p className="text-xs text-muted-foreground">
                  User can view but not control devices or run automations
                </p>
              </div>
              <Switch
                id="previewOnly"
                checked={previewOnly}
                onCheckedChange={setPreviewOnly}
              />
            </div>

            <Button
              onClick={handleCreate}
              disabled={loading || !firstName || !lastName || pin.length !== 5}
              className="w-full"
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create User
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
