-- SECURITY: revert overly-permissive profiles SELECT policy and expose only safe fields via an RPC
DROP POLICY IF EXISTS "Authenticated users can view basic profile info" ON public.profiles;

-- Returns ONLY safe public profile fields for a set of user_ids
CREATE OR REPLACE FUNCTION public.get_public_profiles(user_ids uuid[])
RETURNS TABLE (
  user_id uuid,
  first_name text,
  last_name text,
  avatar_url text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO public
AS $$
  SELECT p.user_id, p.first_name, p.last_name, p.avatar_url
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND p.user_id = ANY(user_ids);
$$;

GRANT EXECUTE ON FUNCTION public.get_public_profiles(uuid[]) TO authenticated;