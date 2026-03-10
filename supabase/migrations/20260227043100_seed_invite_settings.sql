insert into public.app_settings (key, value) values
  ('invites_enabled', 'true'::jsonb),
  ('invite_expiry_days', '7'::jsonb),
  ('invite_limit_count', '10'::jsonb),
  ('invite_limit_period_days', '30'::jsonb)
on conflict (key) do nothing;
