ALTER TABLE public.profiles
ADD COLUMN notification_preferences JSONB
DEFAULT '{"product_updates": true, "marketing": true, "security_alerts": true}'::jsonb;
