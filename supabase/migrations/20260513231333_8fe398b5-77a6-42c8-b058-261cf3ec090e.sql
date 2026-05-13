
-- 1. Replace overly-permissive profile INSERT policy
DROP POLICY IF EXISTS "Service role can insert profiles" ON public.profiles;

CREATE POLICY "Admins can insert profiles"
ON public.profiles
FOR INSERT
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 2. Prevent users from modifying privileged columns on their own profile
CREATE OR REPLACE FUNCTION public.prevent_privileged_profile_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Admins and SECURITY DEFINER functions (where auth.uid() IS NULL) are exempt
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  -- Force privileged columns to retain their existing values for non-admin self-updates
  NEW.approved := OLD.approved;
  NEW.access_expires_at := OLD.access_expires_at;
  NEW.front_door_code := OLD.front_door_code;
  NEW.front_door_code_expires_at := OLD.front_door_code_expires_at;
  NEW.preview_only := OLD.preview_only;
  NEW.pin := OLD.pin;
  NEW.user_id := OLD.user_id;
  NEW.email := OLD.email;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_privileged_profile_changes_trigger ON public.profiles;
CREATE TRIGGER prevent_privileged_profile_changes_trigger
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.prevent_privileged_profile_changes();

-- 3. Restrict device_action_logs SELECT to own rows (admins still see all)
DROP POLICY IF EXISTS "Authenticated users can view all action logs" ON public.device_action_logs;

CREATE POLICY "Users can view their own action logs"
ON public.device_action_logs
FOR SELECT
USING (
  public.has_role(auth.uid(), 'admin')
  OR (auth.uid() = user_id AND public.is_access_valid(auth.uid()))
);
