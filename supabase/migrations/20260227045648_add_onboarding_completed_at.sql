-- Add onboarding_completed_at to profiles
-- NULL = user has not dismissed onboarding, non-NULL = dismissed
ALTER TABLE public.profiles
ADD COLUMN onboarding_completed_at timestamptz;

COMMENT ON COLUMN public.profiles.onboarding_completed_at IS
  'Timestamp when user dismissed the onboarding checklist. NULL means not yet dismissed.';
