-- Fix the function search path for validate_front_door_code
CREATE OR REPLACE FUNCTION public.validate_front_door_code()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.front_door_code IS NOT NULL AND NEW.front_door_code !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Front door code must be exactly 4 digits';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;