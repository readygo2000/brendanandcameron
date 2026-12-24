import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Session, User } from "@supabase/supabase-js";

interface AuthState {
  session: Session | null;
  user: User | null;
  loading: boolean;
  isApproved: boolean | null;
  isAdmin: boolean;
}

export function useAuth(redirectOnUnauthenticated = true) {
  const [authState, setAuthState] = useState<AuthState>({
    session: null,
    user: null,
    loading: true,
    isApproved: null,
    isAdmin: false,
  });
  const navigate = useNavigate();

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setAuthState(prev => ({
          ...prev,
          session,
          user: session?.user ?? null,
        }));

        if (!session && redirectOnUnauthenticated) {
          navigate("/auth");
        } else if (session?.user) {
          // Defer Supabase calls with setTimeout
          setTimeout(() => {
            checkUserStatus(session.user.id);
          }, 0);
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setAuthState(prev => ({
        ...prev,
        session,
        user: session?.user ?? null,
        loading: false,
      }));

      if (!session && redirectOnUnauthenticated) {
        navigate("/auth");
      } else if (session?.user) {
        checkUserStatus(session.user.id);
      } else {
        setAuthState(prev => ({ ...prev, loading: false }));
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate, redirectOnUnauthenticated]);

  const checkUserStatus = async (userId: string) => {
    try {
      // Check if user is approved and access is valid (not expired)
      const { data: profile } = await supabase
        .from('profiles')
        .select('approved, access_expires_at')
        .eq('user_id', userId)
        .maybeSingle();

      // Check if access has expired
      const isExpired = profile?.access_expires_at 
        ? new Date(profile.access_expires_at) < new Date()
        : false;
      
      const isApproved = profile?.approved && !isExpired;

      // Check if user is admin
      const { data: roles } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);

      const isAdmin = roles?.some(r => r.role === 'admin') ?? false;

      setAuthState(prev => ({
        ...prev,
        isApproved,
        isAdmin,
        loading: false,
      }));
    } catch (error) {
      console.error('Error checking user status:', error);
      setAuthState(prev => ({
        ...prev,
        isApproved: false,
        isAdmin: false,
        loading: false,
      }));
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate("/auth");
  };

  return {
    ...authState,
    signOut,
  };
}
