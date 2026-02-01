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
  const [checkingSession, setCheckingSession] = useState(true);
  const [pendingApproval, setPendingApproval] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState("");
  
  // Signup flow state
  const [signupStep, setSignupStep] = useState<SignupStep>("pin");
  const [pinUserInfo, setPinUserInfo] = useState<PinUserInfo | null>(null);
  
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (session) {
          setTimeout(() => {
            checkApprovalStatus(session.user.id, session.user.email || "");
          }, 0);
        } else {
          setPendingApproval(false);
          setCheckingSession(false);
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        checkApprovalStatus(session.user.id, session.user.email || "");
      } else {
        setCheckingSession(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const checkApprovalStatus = async (userId: string, userEmail: string) => {
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('approved, access_expires_at')
        .eq('user_id', userId)
        .maybeSingle();

      const isExpired = profile?.access_expires_at 
        ? new Date(profile.access_expires_at) < new Date()
        : false;

      if (profile?.approved && !isExpired) {
        navigate("/");
      } else {
        setCurrentUserEmail(userEmail);
        setPendingApproval(true);
        setCheckingSession(false);
      }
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
          description: error.errors[0].message,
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

  const handlePinValidation = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      pinSchema.parse(pin);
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
          description: error.errors[0].message,
          variant: "destructive",
        });
        return;
      }
    }

    setLoading(true);
    
    try {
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

      // Now claim the PIN and link it to the new user
      const { data: claimData, error: claimError } = await supabase.functions.invoke('validate-pin', {
        body: { 
          action: 'claim', 
          pin, 
          userId: authData.user.id,
          email: email.trim(),
        },
      });

      if (claimError || !claimData.success) {
        console.error('PIN claim error:', claimError || claimData.error);
        // Still show success since user was created, they just need admin help
      }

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

  const resetSignupFlow = () => {
    setSignupStep("pin");
    setPinUserInfo(null);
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
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary shadow-lg">
            <Home className="h-7 w-7 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Cottage Control</h1>
            <p className="text-sm text-muted-foreground">Automation Center</p>
          </div>
        </div>

        <Card className="border-2">
          <CardHeader className="text-center">
            <CardTitle>Welcome to the Cottage</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="signin" className="w-full" onValueChange={() => resetSignupFlow()}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin">Sign In</TabsTrigger>
                <TabsTrigger value="signup">Sign Up</TabsTrigger>
              </TabsList>
              
              <TabsContent value="signin">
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
                  <form onSubmit={handleSignUp} className="space-y-4">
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
                          Create your login credentials below
                        </p>
                      </div>
                    </div>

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
                      Create Account
                    </Button>
                  </form>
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
