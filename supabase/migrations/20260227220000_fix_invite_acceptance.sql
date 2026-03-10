-- Fix invite acceptance trigger and related issues
--
-- 1) create_invite() needs extensions schema for gen_random_bytes()
-- 2) handle_auth_activity() crashes on nil UUID actor_id during signup
-- 3) accept_invite_for_user() can't read invites due to RLS (postgres is not superuser)
-- 4) PL/pgSQL plan caching with SELECT INTO ignores new RLS policies; FOR loop avoids this

-- 1) Fix create_invite search_path to include extensions (for gen_random_bytes)
ALTER FUNCTION public.create_invite(text, text) SET search_path = public, extensions;

-- 2) Fix handle_auth_activity to handle nil UUIDs and missing users
CREATE OR REPLACE FUNCTION public.handle_auth_activity()
RETURNS trigger AS $$
DECLARE
  v_actor_id uuid;
  v_action text;
BEGIN
  v_actor_id := (NEW.payload->>'actor_id')::uuid;
  v_action := COALESCE(NEW.payload->>'action', 'unknown');

  -- Skip events without a valid user (system events or nil UUIDs)
  IF v_actor_id IS NULL OR v_actor_id = '00000000-0000-0000-0000-000000000000' THEN
    RETURN NEW;
  END IF;

  -- Skip if user doesn't exist yet (e.g. during signup via admin API)
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = v_actor_id) THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.activity_log (user_id, actor_id, category, action, description, target_type, ip_address, created_at)
  VALUES (
    v_actor_id,
    v_actor_id,
    'auth',
    v_action,
    CASE v_action
      WHEN 'login' THEN 'Signed in'
      WHEN 'logout' THEN 'Signed out'
      WHEN 'user_signedup' THEN 'Account created'
      WHEN 'token_refreshed' THEN 'Session refreshed'
      WHEN 'user_updated' THEN 'Account updated'
      WHEN 'password_recovery' THEN 'Password reset requested'
      ELSE v_action
    END,
    NULL,
    CASE WHEN NEW.ip_address IS NOT NULL AND NEW.ip_address != '' THEN NEW.ip_address::inet ELSE NULL END,
    NEW.created_at
  );

  RETURN NEW;
END;
$$ language plpgsql security definer;

-- 3) RLS policies for postgres role on invites (needed by SECURITY DEFINER triggers)
CREATE POLICY "Service role can read invites"
  ON public.invites FOR SELECT TO postgres USING (true);

CREATE POLICY "Service role can update invites"
  ON public.invites FOR UPDATE TO postgres USING (true) WITH CHECK (true);

-- 4) Rewrite accept_invite_for_user with FOR loop (avoids plan caching issues with RLS)
CREATE OR REPLACE FUNCTION public.accept_invite_for_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  invite_row record;
  inviter_name_val text;
  new_user_email text;
BEGIN
  -- Get new user's email
  SELECT email INTO new_user_email FROM auth.users WHERE id = new.id;

  -- Find matching pending invite (FOR loop avoids plan caching issues with RLS)
  FOR invite_row IN
    SELECT * FROM public.invites
    WHERE email = new_user_email
      AND status = 'pending'
      AND expires_at > now()
    ORDER BY created_at DESC
    LIMIT 1
  LOOP
    -- Mark invite as accepted
    UPDATE public.invites
    SET status = 'accepted',
        accepted_by = new.id,
        accepted_at = now()
    WHERE id = invite_row.id;

    -- Get inviter name for activity log
    SELECT coalesce(first_name, 'Someone') INTO inviter_name_val
    FROM public.profiles WHERE id = invite_row.invited_by;

    -- Notify the inviter
    INSERT INTO public.notifications (user_id, type, title, body, action_url, metadata)
    VALUES (
      invite_row.invited_by,
      'social',
      'Invite accepted!',
      coalesce(new.first_name, '') || ' ' || coalesce(new.last_name, '') || ' (' || new_user_email || ') accepted your invite.',
      null,
      json_build_object('invite_id', invite_row.id, 'accepted_by', new.id)::jsonb
    );

    -- Log activity
    INSERT INTO public.activity_log (user_id, actor_id, category, action, description, target_type, metadata)
    VALUES (
      new.id,
      new.id,
      'invite',
      'accepted',
      'Accepted invite from ' || inviter_name_val,
      'invite',
      json_build_object('invite_id', invite_row.id, 'invited_by', invite_row.invited_by)::jsonb
    );
  END LOOP;

  RETURN new;
END;
$$;
