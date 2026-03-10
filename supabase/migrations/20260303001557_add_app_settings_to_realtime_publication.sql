-- Add app_settings to the supabase_realtime publication so that
-- postgres_changes subscriptions on this table receive events.
ALTER PUBLICATION supabase_realtime ADD TABLE public.app_settings;
