-- Add preview_only column to profiles table
ALTER TABLE public.profiles
ADD COLUMN preview_only boolean NOT NULL DEFAULT false;

-- Add comment for documentation
COMMENT ON COLUMN public.profiles.preview_only IS 'When true, user can view the app but cannot trigger device actions or automations';