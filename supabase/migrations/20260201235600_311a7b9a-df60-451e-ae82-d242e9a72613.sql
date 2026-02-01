-- Add automation_id column to track which automation triggered the action (null = user action)
ALTER TABLE public.device_action_logs 
ADD COLUMN automation_id uuid REFERENCES public.automations(id) ON DELETE SET NULL;

-- Add performer_name column to store the name of who performed the action
-- For users, this will be fetched from profiles; for automations, this is stored directly
ALTER TABLE public.device_action_logs 
ADD COLUMN performer_name text;

-- Create an index for faster queries by automation
CREATE INDEX idx_device_action_logs_automation_id ON public.device_action_logs(automation_id);

-- Create an index for faster queries by created_at for history
CREATE INDEX idx_device_action_logs_created_at ON public.device_action_logs(created_at DESC);

-- Drop existing restrictive policies
DROP POLICY IF EXISTS "Users can view their own action logs" ON public.device_action_logs;
DROP POLICY IF EXISTS "Users can insert their own action logs" ON public.device_action_logs;

-- Create new policies that allow viewing all action logs for authenticated users
-- but only inserting their own
CREATE POLICY "Authenticated users can view all action logs" 
ON public.device_action_logs 
FOR SELECT 
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Users can insert their own action logs" 
ON public.device_action_logs 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

-- Allow service role to insert automation action logs (via edge function)
-- This is handled by service role key bypassing RLS