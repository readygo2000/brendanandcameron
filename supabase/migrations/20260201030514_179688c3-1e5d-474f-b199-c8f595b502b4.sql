-- Create device action logs table to track user actions
CREATE TABLE public.device_action_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  device_id UUID REFERENCES public.devices(id) ON DELETE CASCADE NOT NULL,
  action_type TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.device_action_logs ENABLE ROW LEVEL SECURITY;

-- Users can view their own action logs
CREATE POLICY "Users can view their own action logs"
ON public.device_action_logs
FOR SELECT
USING (auth.uid() = user_id);

-- Authenticated users can insert their own action logs
CREATE POLICY "Users can insert their own action logs"
ON public.device_action_logs
FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Create automations table
CREATE TABLE public.automations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  schedule_time TIME NOT NULL,
  schedule_days INTEGER[] NOT NULL DEFAULT '{}',
  actions JSONB NOT NULL DEFAULT '[]',
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.automations ENABLE ROW LEVEL SECURITY;

-- All authenticated users can view all automations
CREATE POLICY "Authenticated users can view all automations"
ON public.automations
FOR SELECT
USING (auth.uid() IS NOT NULL);

-- All authenticated users can create automations
CREATE POLICY "Authenticated users can create automations"
ON public.automations
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

-- All authenticated users can update any automation
CREATE POLICY "Authenticated users can update automations"
ON public.automations
FOR UPDATE
USING (auth.uid() IS NOT NULL);

-- All authenticated users can delete any automation
CREATE POLICY "Authenticated users can delete automations"
ON public.automations
FOR DELETE
USING (auth.uid() IS NOT NULL);

-- Add trigger for updated_at
CREATE TRIGGER update_automations_updated_at
BEFORE UPDATE ON public.automations
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();