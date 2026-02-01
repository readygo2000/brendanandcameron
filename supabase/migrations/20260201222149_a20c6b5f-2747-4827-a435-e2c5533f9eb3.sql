-- Add new columns to profiles table for PIN-based user creation
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS first_name text,
ADD COLUMN IF NOT EXISTS last_name text,
ADD COLUMN IF NOT EXISTS pin text;

-- Add unique constraint on PIN (only for non-null values)
CREATE UNIQUE INDEX IF NOT EXISTS profiles_pin_unique ON public.profiles (pin) WHERE pin IS NOT NULL;

-- Remove the trigger that auto-creates profiles on signup
-- We now want admin-created profiles only
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- Create a function to validate PIN during signup (called by edge function)
CREATE OR REPLACE FUNCTION public.validate_pin_and_claim(_pin text, _user_id uuid, _email text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  profile_record RECORD;
BEGIN
  -- Find profile with this PIN that hasn't been claimed yet
  SELECT id, first_name, last_name, user_id, approved, access_expires_at
  INTO profile_record
  FROM public.profiles
  WHERE pin = _pin AND user_id IS NULL;
  
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Invalid PIN or already claimed');
  END IF;
  
  -- Update the profile with the new user_id and email
  UPDATE public.profiles
  SET user_id = _user_id, email = _email, pin = NULL, approved = true
  WHERE id = profile_record.id;
  
  RETURN json_build_object(
    'success', true,
    'first_name', profile_record.first_name,
    'last_name', profile_record.last_name
  );
END;
$$;

-- Create function to look up PIN without claiming (for validation step)
CREATE OR REPLACE FUNCTION public.lookup_pin(_pin text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  profile_record RECORD;
BEGIN
  SELECT first_name, last_name
  INTO profile_record
  FROM public.profiles
  WHERE pin = _pin AND user_id IS NULL;
  
  IF NOT FOUND THEN
    RETURN json_build_object('valid', false);
  END IF;
  
  RETURN json_build_object(
    'valid', true,
    'first_name', profile_record.first_name,
    'last_name', profile_record.last_name
  );
END;
$$;

-- Allow user_id to be nullable since admin creates profile before user signs up
ALTER TABLE public.profiles ALTER COLUMN user_id DROP NOT NULL;

-- Update RLS to allow anonymous PIN lookup
CREATE POLICY "Anyone can lookup PIN" 
ON public.profiles 
FOR SELECT 
USING (pin IS NOT NULL AND user_id IS NULL);

-- Make email nullable since it's set during signup, not creation
ALTER TABLE public.profiles ALTER COLUMN email DROP NOT NULL;