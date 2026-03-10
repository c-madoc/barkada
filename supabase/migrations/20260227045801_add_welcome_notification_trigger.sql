-- Send a welcome notification when a new profile is created
CREATE OR REPLACE FUNCTION public.handle_welcome_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_enabled boolean;
  v_app_name text;
BEGIN
  -- Check if onboarding is enabled
  SELECT (value::text)::boolean INTO v_enabled
  FROM public.app_settings
  WHERE key = 'enable_onboarding';

  -- Default to true if setting doesn't exist yet
  IF v_enabled IS NULL THEN
    v_enabled := true;
  END IF;

  IF NOT v_enabled THEN
    RETURN NEW;
  END IF;

  -- Get app name for the notification
  SELECT value::text INTO v_app_name
  FROM public.app_settings
  WHERE key = 'app_name';

  IF v_app_name IS NULL THEN
    v_app_name := 'the app';
  END IF;

  -- Remove surrounding quotes if present (stored as JSON text)
  v_app_name := trim(both '"' from v_app_name);

  PERFORM notify_user(
    NEW.id,
    'system',
    'Welcome to ' || v_app_name || '!',
    'Complete your profile to get started.',
    '/dashboard',
    '{}'::jsonb
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_profile_created_welcome_notification
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_welcome_notification();
