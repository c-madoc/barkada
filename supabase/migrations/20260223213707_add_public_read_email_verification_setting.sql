-- Allow any authenticated user to read the require_email_verification setting
-- Needed so proxy.ts can check this flag with the anon key session
CREATE POLICY "Anyone can read email verification setting"
  ON public.app_settings FOR SELECT
  USING (key = 'require_email_verification');
