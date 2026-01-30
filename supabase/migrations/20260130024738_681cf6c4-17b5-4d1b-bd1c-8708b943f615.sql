-- Add access expiration column to profiles
ALTER TABLE public.profiles 
ADD COLUMN access_expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;

-- Create a function to check if user access has expired
CREATE OR REPLACE FUNCTION public.is_access_valid(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT approved AND (access_expires_at IS NULL OR access_expires_at > now()) 
     FROM public.profiles 
     WHERE user_id = _user_id),
    false
  )
$$;