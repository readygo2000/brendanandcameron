import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Home, Loader2, CheckCircle2, ArrowLeft, User } from "lucide-react";
import { z } from "zod";
import { PendingApproval } from "@/components/auth/PendingApproval";

const emailSchema = z.string().email("Please enter a valid email address");
const passwordSchema = z.string().min(6, "Password must be at least 6 characters");
const pinSchema = z.string().regex(/^\d{5}$/, "PIN must be exactly 5 digits");

type SignupStep = "pin" | "details" | "success";

interface PinUserInfo {
  firstName: string;
  lastName: string;
}

export default function Auth() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [pendingApproval, setPendingApproval] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState("");
  
  // Signup flow state
  const [signupStep, setSignupStep] = useState<SignupStep>("pin");
  const [pinUserInfo, setPinUserInfo] = useState<PinUserInfo | null>(null);
  const [validatedPin, setValidatedPin] = useState<string>("");
  
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (session) {
          setTimeout(() => {
            handleSessionCreated(session.user.id, session.user.email || "");
          }, 0);
        } else {
          setPendingApproval(false);
          setCheckingSession(false);
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        handleSessionCreated(session.user.id, session.user.email || "");
      } else {
        setCheckingSession(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  const claimPendingPin = async (userId: string, userEmail: string) => {
    const storedPin = sessionStorage.getItem("pendingPin");
    if (!storedPin) {
      return { attempted: false, claimed: false };
    }

    const { data, error } = await supabase.functions.invoke("validate-pin", {
      body: {
        action: "claim",
        pin: storedPin,
        userId,
        email: userEmail,
      },
    });

    if (error || !data?.success) {
      console.error("PIN claim error:", error || data?.error || data);
      // Keep pendingPin so we can retry later (e.g. after a refresh)
      return { attempted: true, claimed: false };
    }

    sessionStorage.removeItem("pendingPin");
    return { attempted: true, claimed: true };
  };

  const handleSessionCreated = async (userId: string, userEmail: string) => {
    // If the user just completed PIN signup (email/password OR Google), we might
    // receive the auth session BEFORE the PIN claim finishes. So we:
    // 1) claim the PIN if it was stored
    // 2) poll briefly for approved=true before showing PendingApproval
    const { attempted } = await claimPendingPin(userId, userEmail);
    checkApprovalStatus(userId, userEmail, { retry: attempted });
  };

  const checkApprovalStatus = async (
    userId: string,
    userEmail: string,
    options?: { retry?: boolean }
  ) => {
    try {
      const maxAttempts = options?.retry ? 12 : 1;
      const delayMs = options?.retry ? 500 : 0;

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("approved, access_expires_at")
          .eq("user_id", userId)
          .maybeSingle();

        if (profileError) {
          console.error("Error reading profile:", profileError);
        }

        const isExpired = profile?.access_expires_at
          ? new Date(profile.access_expires_at) < new Date()
          : false;

        if (profile?.approved && !isExpired) {
          // Log the login activity
          try {
            const session = await supabase.auth.getSession();
            if (session.data.session?.access_token) {
              await fetch(
                `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/user_activity_logs`,
                {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'apikey': import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
                    'Authorization': `Bearer ${session.data.session.access_token}`,
                  },
                  body: JSON.stringify({
                    user_id: userId,
                    activity_type: 'login',
                    metadata: { method: 'session' },
                  }),
                }
              );
            }
          } catch (error) {
            console.error('Failed to log login activity:', error);
          }
          
          // Fetch user's preferred landing page
          try {
            const { data: userSettings } = await supabase
              .from('user_settings')
              .select('default_landing_page')
              .eq('user_id', userId)
              .maybeSingle();
            
            const landingPage = userSettings?.default_landing_page || 'dashboard';
            const pathMap: Record<string, string> = {
              dashboard: '/',
              devices: '/devices',
              automations: '/automations',
              guide: '/guide',
              transit: '/transit',
              help: '/help',
              settings: '/settings',
            };
            navigate(pathMap[landingPage] || '/');
          } catch {
            navigate("/");
          }
          return;
        }

        // If we're in a PIN flow, give the backend a moment to finish linking/approving.
        if (attempt < maxAttempts - 1) {
          await sleep(delayMs);
        }
      }

      setCurrentUserEmail(userEmail);
      setPendingApproval(true);
      setCheckingSession(false);
    } catch (error) {
      console.error('Error checking approval status:', error);
      setCurrentUserEmail(userEmail);
      setPendingApproval(true);
      setCheckingSession(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      emailSchema.parse(email.trim());
      passwordSchema.parse(password);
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
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      toast({
        title: "Sign in failed",
        description: error.message === "Invalid login credentials" 
          ? "Invalid email or password. Please try again." 
          : error.message,
        variant: "destructive",
      });
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({ provider: "google",
        options: { redirectTo: window.location.origin + "/auth" },
      });
      
      if (error) {
        toast({
          title: "Sign in failed",
          description: error.message || "Failed to sign in with Google",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Google sign in error:', error);
      toast({
        title: "Sign in failed",
        description: "Failed to sign in with Google",
        variant: "destructive",
      });
    } finally {
      setGoogleLoading(false);
    }
  };

  const handlePinValidation = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      pinSchema.parse(pin);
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
      const { data, error } = await supabase.functions.invoke('validate-pin', {
        body: { action: 'lookup', pin },
      });

      if (error) throw error;
      
      if (!data.valid) {
        toast({
          title: "Invalid PIN",
          description: "This PIN is not valid or has already been used.",
          variant: "destructive",
        });
        return;
      }

      setPinUserInfo({
        firstName: data.first_name,
        lastName: data.last_name,
      });
      setValidatedPin(pin);
      setSignupStep("details");
    } catch (error) {
      console.error('PIN validation error:', error);
      toast({
        title: "Error",
        description: "Failed to validate PIN. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      emailSchema.parse(email.trim());
      passwordSchema.parse(password);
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
      // Store the validated PIN so that if the auth session event fires immediately,
      // the onAuthStateChange handler can claim it before checking approval.
      sessionStorage.setItem("pendingPin", validatedPin);

      // First, create the auth user
      const redirectUrl = `${window.location.origin}/`;
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: redirectUrl,
        },
      });

      if (authError) {
        if (authError.message.includes("already registered")) {
          toast({
            title: "Account exists",
            description: "This email is already registered. Please sign in instead.",
            variant: "destructive",
          });
        } else {
          throw authError;
        }
        return;
      }

      if (!authData.user) {
        throw new Error("Failed to create user account");
      }

      // Best-effort claim immediately (handles cases where signUp doesn't establish a session yet).
      // Only clear pendingPin if the claim succeeds.
      await claimPendingPin(authData.user.id, email.trim());

      setSignupStep("success");
    } catch (error) {
      console.error('Signup error:', error);
      toast({
        title: "Sign up failed",
        description: error instanceof Error ? error.message : "Failed to create account",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    // Store the validated PIN in session storage so we can claim it after OAuth redirect
    sessionStorage.setItem('pendingPin', validatedPin);
    
    setGoogleLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({ provider: "google",
        options: { redirectTo: window.location.origin + "/auth" },
      });
      
      if (error) {
        sessionStorage.removeItem('pendingPin');
        toast({
          title: "Sign up failed",
          description: error.message || "Failed to sign up with Google",
          variant: "destructive",
        });
      }
    } catch (error) {
      sessionStorage.removeItem('pendingPin');
      console.error('Google sign up error:', error);
      toast({
        title: "Sign up failed",
        description: "Failed to sign up with Google",
        variant: "destructive",
      });
    } finally {
      setGoogleLoading(false);
    }
  };

  const resetSignupFlow = () => {
    setSignupStep("pin");
    setPinUserInfo(null);
    setValidatedPin("");
    setPin("");
    setEmail("");
    setPassword("");
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (pendingApproval) {
    return <PendingApproval email={currentUserEmail} />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-6">
        {/* Logo */}
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl shadow-md">
            <img src="/favicon.png" alt="Cottage Control" className="h-16 w-16 object-contain" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Cottage Control</h1>
            <p className="text-sm text-muted-foreground">Automation Center</p>
          </div>
        </div>

        <Card className="shadow-md">
          <CardHeader className="text-center">
            <CardTitle>Welcome to the Cottage</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="signin" className="w-full" onValueChange={() => resetSignupFlow()}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin">Sign In</TabsTrigger>
                <TabsTrigger value="signup">Sign Up</TabsTrigger>
              </TabsList>
              
              <TabsContent value="signin" className="space-y-4">
                <form onSubmit={handleSignIn} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="signin-email">Email</Label>
                    <Input
                      id="signin-email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoComplete="email"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signin-password">Password</Label>
                    <Input
                      id="signin-password"
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Sign In
                  </Button>
                </form>
                
                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-card px-2 text-muted-foreground">Or</span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleGoogleSignIn}
                  disabled={googleLoading}
                >
                  {googleLoading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                      <path
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        fill="#4285F4"
                      />
                      <path
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        fill="#34A853"
                      />
                      <path
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                        fill="#FBBC05"
                      />
                      <path
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                        fill="#EA4335"
                      />
                    </svg>
                  )}
                  Sign in with Google
                </Button>
              </TabsContent>

              <TabsContent value="signup">
                {signupStep === "pin" && (
                  <form onSubmit={handlePinValidation} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="signup-pin">Your 5-Digit PIN</Label>
                      <Input
                        id="signup-pin"
                        type="text"
                        inputMode="numeric"
                        placeholder="12345"
                        value={pin}
                        onChange={(e) => {
                          const value = e.target.value.replace(/\D/g, '').slice(0, 5);
                          setPin(value);
                        }}
                        maxLength={5}
                        className="text-center text-2xl font-mono tracking-[0.5em]"
                        required
                      />
                    </div>
                    <p className="text-xs text-muted-foreground text-center">
                      Enter the PIN provided by your administrator to create your account.
                    </p>
                    <Button type="submit" className="w-full" disabled={loading || pin.length !== 5}>
                      {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Verify PIN
                    </Button>
                  </form>
                )}

                {signupStep === "details" && pinUserInfo && (
                  <div className="space-y-4">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={resetSignupFlow}
                      className="mb-2 -ml-2"
                    >
                      <ArrowLeft className="h-4 w-4 mr-1" />
                      Back
                    </Button>

                    <div className="flex items-center gap-3 p-3 rounded-lg bg-primary/10 border border-primary/20">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20">
                        <User className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-foreground">
                          {pinUserInfo.firstName} {pinUserInfo.lastName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Choose how to create your account
                        </p>
                      </div>
                    </div>

                    {/* Google Sign Up Option */}
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={handleGoogleSignUp}
                      disabled={googleLoading}
                    >
                      {googleLoading ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                          <path
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            fill="#4285F4"
                          />
                          <path
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            fill="#34A853"
                          />
                          <path
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                            fill="#FBBC05"
                          />
                          <path
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                            fill="#EA4335"
                          />
                        </svg>
                      )}
                      Sign up with Google
                    </Button>

                    <div className="relative">
                      <div className="absolute inset-0 flex items-center">
                        <span className="w-full border-t" />
                      </div>
                      <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-card px-2 text-muted-foreground">Or use email</span>
                      </div>
                    </div>

                    <form onSubmit={handleSignUp} className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="signup-email">Email</Label>
                        <Input
                          id="signup-email"
                          type="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                          autoComplete="email"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="signup-password">Password</Label>
                        <Input
                          id="signup-password"
                          type="password"
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                          autoComplete="new-password"
                        />
                      </div>
                      <Button type="submit" className="w-full" disabled={loading}>
                        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Create Account with Email
                      </Button>
                    </form>
                  </div>
                )}

                {signupStep === "success" && (
                  <div className="space-y-4 text-center">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-device-security/10">
                      <CheckCircle2 className="h-8 w-8 text-device-security" />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold">Account Created!</h3>
                      <p className="text-sm text-muted-foreground mt-1">
                        Please check your email to verify your account, then sign in.
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={resetSignupFlow}
                    >
                      Back to Sign In
                    </Button>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
