-- Fix the overly permissive policy - restrict it to SELECT only on specific columns via the lookup_pin function
-- The policy isn't needed since we use SECURITY DEFINER functions for PIN operations
DROP POLICY IF EXISTS "Anyone can lookup PIN" ON public.profiles;