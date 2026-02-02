-- Add dashboard section order column to user_settings
ALTER TABLE public.user_settings 
ADD COLUMN dashboard_section_order TEXT[] NOT NULL DEFAULT ARRAY['favorites', 'quick_actions', 'recent_actions', 'upcoming_automations']::TEXT[];