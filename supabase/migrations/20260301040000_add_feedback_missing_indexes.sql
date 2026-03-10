-- Add missing indexes on foreign keys flagged by Supabase performance advisor
CREATE INDEX IF NOT EXISTS idx_feedback_messages_user_id ON public.feedback_messages (user_id);
CREATE INDEX IF NOT EXISTS idx_feedback_attachments_user_id ON public.feedback_attachments (user_id);
CREATE INDEX IF NOT EXISTS idx_feedback_attachments_message_id ON public.feedback_attachments (message_id);
