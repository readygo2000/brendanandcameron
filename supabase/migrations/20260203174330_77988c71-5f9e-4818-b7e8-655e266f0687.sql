-- Insert default session length setting (5 days = 432000 seconds)
INSERT INTO public.app_settings (key, value)
VALUES ('session_length_days', '5')
ON CONFLICT (key) DO NOTHING;