-- Add ai_usage_log to the Realtime publication so admin dashboard receives live updates
ALTER PUBLICATION supabase_realtime ADD TABLE public.ai_usage_log;
