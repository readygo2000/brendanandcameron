-- Drop the old user_quick_actions table and create new user_shortcuts table
-- that supports both automations and device actions

-- Create new user_shortcuts table
CREATE TABLE public.user_shortcuts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  shortcut_type TEXT NOT NULL CHECK (shortcut_type IN ('automation', 'device_action')),
  automation_id UUID REFERENCES public.automations(id) ON DELETE CASCADE,
  device_id UUID REFERENCES public.devices(id) ON DELETE CASCADE,
  action_type TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  -- Ensure proper references based on shortcut_type
  CONSTRAINT valid_automation_shortcut CHECK (
    (shortcut_type = 'automation' AND automation_id IS NOT NULL AND device_id IS NULL AND action_type IS NULL) OR
    (shortcut_type = 'device_action' AND device_id IS NOT NULL AND action_type IS NOT NULL AND automation_id IS NULL)
  ),
  -- Prevent duplicate shortcuts for same user
  CONSTRAINT unique_automation_shortcut UNIQUE (user_id, automation_id) DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT unique_device_action_shortcut UNIQUE (user_id, device_id, action_type) DEFERRABLE INITIALLY DEFERRED
);

-- Enable RLS
ALTER TABLE public.user_shortcuts ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Users can view their own shortcuts"
ON public.user_shortcuts
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can manage their own shortcuts"
ON public.user_shortcuts
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own shortcuts"
ON public.user_shortcuts
FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own shortcuts"
ON public.user_shortcuts
FOR DELETE
USING (auth.uid() = user_id);

-- Rename is_system_quick_action to default_for_new_users on automations table
ALTER TABLE public.automations 
RENAME COLUMN is_system_quick_action TO default_for_new_users;

-- Migrate existing user_quick_actions data to user_shortcuts
INSERT INTO public.user_shortcuts (user_id, shortcut_type, automation_id, sort_order, created_at)
SELECT user_id, 'automation', automation_id, sort_order, created_at
FROM public.user_quick_actions;

-- Drop old table
DROP TABLE public.user_quick_actions;

-- Create function to push default shortcuts to new/reactivated users
CREATE OR REPLACE FUNCTION public.push_default_shortcuts_to_user(_user_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  automation_record RECORD;
  current_sort_order INTEGER;
  max_shortcuts INTEGER := 8;
  current_count INTEGER;
BEGIN
  -- Get current shortcut count for user
  SELECT COUNT(*) INTO current_count 
  FROM user_shortcuts 
  WHERE user_id = _user_id;
  
  -- Get current max sort order
  SELECT COALESCE(MAX(sort_order), -1) INTO current_sort_order 
  FROM user_shortcuts 
  WHERE user_id = _user_id;
  
  -- Add default automations as shortcuts
  FOR automation_record IN 
    SELECT id FROM automations 
    WHERE default_for_new_users = true 
    AND trigger_type = 'manual'
    AND id NOT IN (
      SELECT automation_id FROM user_shortcuts 
      WHERE user_id = _user_id AND automation_id IS NOT NULL
    )
  LOOP
    -- Check if we've hit the limit
    IF current_count >= max_shortcuts THEN
      EXIT;
    END IF;
    
    current_sort_order := current_sort_order + 1;
    
    INSERT INTO user_shortcuts (user_id, shortcut_type, automation_id, sort_order)
    VALUES (_user_id, 'automation', automation_record.id, current_sort_order);
    
    current_count := current_count + 1;
  END LOOP;
END;
$$;