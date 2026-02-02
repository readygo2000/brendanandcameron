-- Add policy to allow authenticated users to view basic profile info (name, avatar)
-- This is needed for Action History to show who performed each action
CREATE POLICY "Authenticated users can view basic profile info"
ON public.profiles
FOR SELECT
USING (auth.uid() IS NOT NULL);