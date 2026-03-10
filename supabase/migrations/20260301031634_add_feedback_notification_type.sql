-- Add 'feedback' to notifications type check constraint
ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('admin', 'feedback', 'security', 'social', 'system'));
