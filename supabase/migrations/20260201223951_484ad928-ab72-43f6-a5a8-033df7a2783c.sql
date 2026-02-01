-- Add dashboard_visibility column to devices table
-- Values: 'none' (default), 'owner', 'guests', 'all'
ALTER TABLE public.devices 
ADD COLUMN dashboard_visibility text NOT NULL DEFAULT 'none';

-- Add a check constraint for valid values
ALTER TABLE public.devices
ADD CONSTRAINT devices_dashboard_visibility_check 
CHECK (dashboard_visibility IN ('none', 'owner', 'guests', 'all'));