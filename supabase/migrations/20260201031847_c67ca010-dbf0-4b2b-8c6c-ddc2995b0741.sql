-- Remove restrictive platform check constraint to allow admin-configurable smart systems
ALTER TABLE public.devices DROP CONSTRAINT devices_platform_check;