-- Add trigger_type and system-level quick action flag to automations
ALTER TABLE public.automations 
ADD COLUMN trigger_type text NOT NULL DEFAULT 'scheduled',
ADD COLUMN is_system_quick_action boolean NOT NULL DEFAULT false;

-- Create user quick actions table for user-level quick actions
CREATE TABLE public.user_quick_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  automation_id uuid NOT NULL REFERENCES public.automations(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, automation_id)
);

-- Enable RLS on user_quick_actions
ALTER TABLE public.user_quick_actions ENABLE ROW LEVEL SECURITY;

-- User quick actions policies
CREATE POLICY "Users can view their own quick actions"
ON public.user_quick_actions FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can manage their own quick actions"
ON public.user_quick_actions FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own quick actions"
ON public.user_quick_actions FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own quick actions"
ON public.user_quick_actions FOR DELETE
USING (auth.uid() = user_id);

-- Drop existing automation policies and replace with admin-only for CUD
DROP POLICY IF EXISTS "Authenticated users can create automations" ON public.automations;
DROP POLICY IF EXISTS "Authenticated users can update automations" ON public.automations;
DROP POLICY IF EXISTS "Authenticated users can delete automations" ON public.automations;

-- Admin-only policies for create/update/delete
CREATE POLICY "Admins can create automations"
ON public.automations FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update automations"
ON public.automations FOR UPDATE
USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete automations"
ON public.automations FOR DELETE
USING (has_role(auth.uid(), 'admin'));