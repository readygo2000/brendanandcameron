-- Create device_options table for admin-configurable dropdown lists
CREATE TABLE public.device_options (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  option_type TEXT NOT NULL, -- 'location', 'device_type', 'smart_system'
  value TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(option_type, value)
);

-- Enable RLS
ALTER TABLE public.device_options ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read options
CREATE POLICY "Authenticated users can view device options"
ON public.device_options
FOR SELECT
USING (auth.uid() IS NOT NULL);

-- Only admins can manage options
CREATE POLICY "Admins can insert device options"
ON public.device_options
FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update device options"
ON public.device_options
FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete device options"
ON public.device_options
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));

-- Add trigger for updated_at
CREATE TRIGGER update_device_options_updated_at
BEFORE UPDATE ON public.device_options
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert initial locations
INSERT INTO public.device_options (option_type, value, sort_order) VALUES
('location', 'Garage', 1),
('location', '1st Floor Guest Room', 2),
('location', '1st Floor Bathroom', 3),
('location', 'Entry Hallway', 4),
('location', 'Entry Stairwell', 5),
('location', 'Kitchen', 6),
('location', 'Bar', 7),
('location', 'Dining Room', 8),
('location', 'Living Room', 9),
('location', 'Bedroom Stairwell', 10),
('location', 'Bedroom Hallway', 11),
('location', '3rd Floor Guest Room', 12),
('location', '3rd Floor Bathroom', 13),
('location', 'Master Bedroom', 14),
('location', 'Master Bathroom', 15),
('location', 'Office Stairwell', 16),
('location', 'Office', 17),
('location', 'Patio', 18);

-- Insert initial device types
INSERT INTO public.device_options (option_type, value, sort_order) VALUES
('device_type', 'Switch', 1),
('device_type', 'Light-Dimmable', 2),
('device_type', 'Light-On/Off', 3),
('device_type', 'Garage Door', 4),
('device_type', 'Litter Box', 5);

-- Insert initial smart systems
INSERT INTO public.device_options (option_type, value, sort_order) VALUES
('smart_system', 'MyQ', 1),
('smart_system', 'TP-Link Tapo', 2),
('smart_system', 'Whisker LitterRobot', 3);

-- Update devices table: remove user_id requirement for shared devices, add device_type column
ALTER TABLE public.devices 
  ALTER COLUMN user_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS device_type TEXT;

-- Drop existing RLS policies on devices
DROP POLICY IF EXISTS "Users can delete their own devices" ON public.devices;
DROP POLICY IF EXISTS "Users can insert their own devices" ON public.devices;
DROP POLICY IF EXISTS "Users can update their own devices" ON public.devices;
DROP POLICY IF EXISTS "Users can view their own devices" ON public.devices;

-- Create new policies: all authenticated users can view all devices, only admins can manage
CREATE POLICY "Authenticated users can view all devices"
ON public.devices
FOR SELECT
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can insert devices"
ON public.devices
FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update devices"
ON public.devices
FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete devices"
ON public.devices
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));