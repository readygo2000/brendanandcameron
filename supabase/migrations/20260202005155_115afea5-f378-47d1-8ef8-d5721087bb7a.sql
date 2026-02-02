-- Create a function to push device favorites to a user based on their role
CREATE OR REPLACE FUNCTION public.push_device_favorites_to_user(_user_id uuid, _is_admin boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  max_favorites integer;
  current_count integer;
  available_slots integer;
  visibility_type text;
BEGIN
  -- Determine which visibility type to check based on role
  IF _is_admin THEN
    visibility_type := 'push_admins';
  ELSE
    visibility_type := 'push_guests';
  END IF;
  
  -- Get max favorites setting
  SELECT COALESCE(value::integer, 6) INTO max_favorites
  FROM public.app_settings
  WHERE key = 'max_device_favorites';
  
  IF max_favorites IS NULL THEN
    max_favorites := 6;
  END IF;
  
  -- Get current favorite count for user
  SELECT COUNT(*) INTO current_count
  FROM public.user_device_favorites
  WHERE user_id = _user_id;
  
  available_slots := max_favorites - current_count;
  
  -- Insert favorites for devices with matching visibility, up to available slots
  IF available_slots > 0 THEN
    INSERT INTO public.user_device_favorites (user_id, device_id)
    SELECT _user_id, d.id
    FROM public.devices d
    WHERE d.dashboard_visibility = visibility_type
      AND NOT EXISTS (
        SELECT 1 FROM public.user_device_favorites f
        WHERE f.user_id = _user_id AND f.device_id = d.id
      )
    LIMIT available_slots;
  END IF;
END;
$$;

-- Update validate_pin_and_claim to also push device favorites
CREATE OR REPLACE FUNCTION public.validate_pin_and_claim(_pin text, _user_id uuid, _email text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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
  
  -- Delete any duplicate profile that was created by the auth trigger
  -- This happens because handle_new_user creates a profile, but we want to use the admin-created PIN profile
  DELETE FROM public.profiles 
  WHERE user_id = _user_id AND id != profile_record.id;
  
  -- Update the PIN profile with the new user_id and email, setting approved = true
  UPDATE public.profiles
  SET user_id = _user_id, email = _email, pin = NULL, approved = true
  WHERE id = profile_record.id;
  
  -- Push device favorites to the new user (always as guest since new signups aren't admins by default)
  PERFORM push_device_favorites_to_user(_user_id, false);
  
  RETURN json_build_object(
    'success', true,
    'first_name', profile_record.first_name,
    'last_name', profile_record.last_name
  );
END;
$$;