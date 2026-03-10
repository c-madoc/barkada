-- Add allow_signups to the list of feature flags readable by authenticated users
-- so signup pages can check whether signups are enabled
drop policy if exists "Authenticated users can read feature flags" on public.app_settings;

create policy "Authenticated users can read feature flags"
  on public.app_settings for select
  using (
    key in ('feedback_enabled', 'invites_enabled', 'mfa_enabled', 'enable_onboarding', 'allow_signups')
    and auth.role() = 'authenticated'
  );

-- Also allow anon users to read allow_signups specifically
-- (needed for the signup page which is unauthenticated)
create policy "Anyone can read signup setting"
  on public.app_settings for select
  using (
    key = 'allow_signups'
  );
