-- Drop and recreate the feature flags policy to include blog_enabled
DROP POLICY IF EXISTS "Authenticated users can read feature flags" ON public.app_settings;

CREATE POLICY "Authenticated users can read feature flags"
  ON public.app_settings FOR SELECT
  USING (
    key IN ('feedback_enabled', 'invites_enabled', 'mfa_enabled', 'enable_onboarding', 'blog_enabled')
    AND auth.role() = 'authenticated'
  );
