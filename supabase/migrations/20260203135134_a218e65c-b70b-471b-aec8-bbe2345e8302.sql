-- Add front door code fields to profiles table
ALTER TABLE public.profiles 
ADD COLUMN front_door_code text,
ADD COLUMN front_door_code_expires_at timestamp with time zone;

-- Add constraint to ensure front door code is 4 digits when not null
-- Using a trigger for validation since CHECK constraints must be immutable
CREATE OR REPLACE FUNCTION public.validate_front_door_code()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.front_door_code IS NOT NULL AND NEW.front_door_code !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Front door code must be exactly 4 digits';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER validate_front_door_code_trigger
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.validate_front_door_code();

-- Add index for quick lookup of active door codes
CREATE INDEX idx_profiles_front_door_code ON public.profiles(front_door_code) 
WHERE front_door_code IS NOT NULL;