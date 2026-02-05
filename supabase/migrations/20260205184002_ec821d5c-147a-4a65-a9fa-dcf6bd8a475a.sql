-- Add default_landing_page column to user_settings
ALTER TABLE public.user_settings 
ADD COLUMN default_landing_page text NOT NULL DEFAULT 'dashboard';

-- Add a comment for documentation
COMMENT ON COLUMN public.user_settings.default_landing_page IS 'The page to redirect to after login: dashboard, devices, automations, guide, transit, settings';