-- Add default_for_new_users column to guide_sections
ALTER TABLE public.guide_sections 
ADD COLUMN default_for_new_users boolean NOT NULL DEFAULT false;

-- Add default_for_new_users column to transit_stops
ALTER TABLE public.transit_stops 
ADD COLUMN default_for_new_users boolean NOT NULL DEFAULT false;

-- Create function to push default guide favorites to new users
CREATE OR REPLACE FUNCTION public.push_default_guide_favorites_to_user(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  section_record RECORD;
  current_sort_order INTEGER;
  max_favorites INTEGER := 3;
  current_count INTEGER;
BEGIN
  -- Get current favorite count for user
  SELECT COUNT(*) INTO current_count 
  FROM user_guide_favorites 
  WHERE user_id = _user_id;
  
  -- Get current max sort order
  SELECT COALESCE(MAX(sort_order), -1) INTO current_sort_order 
  FROM user_guide_favorites 
  WHERE user_id = _user_id;
  
  -- Add default sections as favorites
  FOR section_record IN 
    SELECT id FROM guide_sections 
    WHERE default_for_new_users = true 
    AND id NOT IN (
      SELECT section_id FROM user_guide_favorites 
      WHERE user_id = _user_id
    )
    ORDER BY sort_order
  LOOP
    -- Check if we've hit the limit
    IF current_count >= max_favorites THEN
      EXIT;
    END IF;
    
    current_sort_order := current_sort_order + 1;
    
    INSERT INTO user_guide_favorites (user_id, section_id, sort_order, show_on_dashboard)
    VALUES (_user_id, section_record.id, current_sort_order, true);
    
    current_count := current_count + 1;
  END LOOP;
END;
$$;

-- Create function to push default transit favorites to new users
CREATE OR REPLACE FUNCTION public.push_default_transit_favorites_to_user(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  stop_record RECORD;
  current_sort_order INTEGER;
  max_favorites INTEGER := 4;
  current_count INTEGER;
BEGIN
  -- Get current favorite count for user
  SELECT COUNT(*) INTO current_count 
  FROM user_transit_favorites 
  WHERE user_id = _user_id;
  
  -- Get current max sort order
  SELECT COALESCE(MAX(sort_order), -1) INTO current_sort_order 
  FROM user_transit_favorites 
  WHERE user_id = _user_id;
  
  -- Add default stops as favorites
  FOR stop_record IN 
    SELECT id FROM transit_stops 
    WHERE default_for_new_users = true 
    AND id NOT IN (
      SELECT stop_id FROM user_transit_favorites 
      WHERE user_id = _user_id
    )
    ORDER BY sort_order
  LOOP
    -- Check if we've hit the limit
    IF current_count >= max_favorites THEN
      EXIT;
    END IF;
    
    current_sort_order := current_sort_order + 1;
    
    INSERT INTO user_transit_favorites (user_id, stop_id, sort_order)
    VALUES (_user_id, stop_record.id, current_sort_order);
    
    current_count := current_count + 1;
  END LOOP;
END;
$$;

-- Update validate_pin_and_claim to also push guide and transit favorites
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
  
  -- Push default guide favorites to the new user
  PERFORM push_default_guide_favorites_to_user(_user_id);
  
  -- Push default transit favorites to the new user
  PERFORM push_default_transit_favorites_to_user(_user_id);
  
  RETURN json_build_object(
    'success', true,
    'first_name', profile_record.first_name,
    'last_name', profile_record.last_name
  );
END;
$$;