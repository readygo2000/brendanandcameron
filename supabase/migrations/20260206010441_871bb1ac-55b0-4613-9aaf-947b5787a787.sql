-- Add page_size column to user_settings for persistent pagination preference
ALTER TABLE public.user_settings 
ADD COLUMN page_size integer NOT NULL DEFAULT 10;