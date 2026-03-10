-- Allow any authenticated user to read feature flag settings
-- Needed so non-admin users can see/hide UI based on feature flags
CREATE POLICY "Authenticated users can read feature flags"
  ON public.app_settings FOR SELECT
  USING (
    key IN ('feedback_enabled', 'invites_enabled', 'mfa_enabled', 'enable_onboarding')
    AND auth.role() = 'authenticated'
  );
