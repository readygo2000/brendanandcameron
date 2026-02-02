-- Update validate_pin_and_claim to also push default shortcuts to new users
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
  
  -- Push default shortcuts to the new user
  PERFORM push_default_shortcuts_to_user(_user_id);
  
  RETURN json_build_object(
    'success', true,
    'first_name', profile_record.first_name,
    'last_name', profile_record.last_name
  );
END;
$$;