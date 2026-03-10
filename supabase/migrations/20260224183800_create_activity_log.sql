-- =============================================================
-- Activity Log: extensible event tracking
-- =============================================================

-- 1. Table
CREATE TABLE public.activity_log (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_id     uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  category     text NOT NULL,
  action       text NOT NULL,
  description  text,
  target_type  text,
  metadata     jsonb DEFAULT '{}'::jsonb,
  ip_address   inet,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- 2. Indexes
CREATE INDEX idx_activity_log_user_created ON public.activity_log (user_id, created_at DESC);
CREATE INDEX idx_activity_log_category_created ON public.activity_log (category, created_at DESC);
CREATE INDEX idx_activity_log_actor_created ON public.activity_log (actor_id, created_at DESC);

-- 3. RLS
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view all activity"
  ON public.activity_log FOR SELECT
  USING (public.is_admin());

-- 4. log_activity() function
CREATE OR REPLACE FUNCTION public.log_activity(
  p_user_id     uuid,
  p_actor_id    uuid,
  p_category    text,
  p_action      text,
  p_description text DEFAULT NULL,
  p_target_type text DEFAULT NULL,
  p_metadata    jsonb DEFAULT '{}'::jsonb,
  p_ip_address  inet DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF auth.uid() != p_user_id AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  INSERT INTO public.activity_log (user_id, actor_id, category, action, description, target_type, metadata, ip_address)
  VALUES (p_user_id, p_actor_id, p_category, p_action, p_description, p_target_type, p_metadata, p_ip_address);
END;
$$;

-- 5. Trigger: auto-copy auth events
-- Note: auth.audit_log_entries has columns: instance_id, id, payload (json), created_at, ip_address (varchar)
-- The action and actor_id are inside the payload JSON, not top-level columns.
CREATE OR REPLACE FUNCTION public.handle_auth_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_action text;
BEGIN
  v_actor_id := (NEW.payload->>'actor_id')::uuid;
  v_action := COALESCE(NEW.payload->>'action', 'unknown');

  -- Skip events without a user (system events)
  IF v_actor_id IS NULL THEN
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
$$;

CREATE TRIGGER on_auth_audit_log_insert
  AFTER INSERT ON auth.audit_log_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_auth_activity();

-- 6. Backfill existing auth events
-- Extract action and actor_id from the payload JSON column
INSERT INTO public.activity_log (user_id, actor_id, category, action, description, target_type, ip_address, created_at)
SELECT
  (aal.payload->>'actor_id')::uuid,
  (aal.payload->>'actor_id')::uuid,
  'auth',
  COALESCE(aal.payload->>'action', 'unknown'),
  CASE COALESCE(aal.payload->>'action', '')
    WHEN 'login' THEN 'Signed in'
    WHEN 'logout' THEN 'Signed out'
    WHEN 'user_signedup' THEN 'Account created'
    WHEN 'token_refreshed' THEN 'Session refreshed'
    WHEN 'user_updated' THEN 'Account updated'
    WHEN 'password_recovery' THEN 'Password reset requested'
    ELSE COALESCE(aal.payload->>'action', 'unknown')
  END,
  NULL,
  CASE WHEN aal.ip_address IS NOT NULL AND aal.ip_address != '' THEN aal.ip_address::inet ELSE NULL END,
  aal.created_at
FROM auth.audit_log_entries aal
WHERE (aal.payload->>'actor_id') IS NOT NULL;

-- 7. Replace admin_get_user_activity to query activity_log
-- Must DROP first because return type changes (4 cols → 10 cols)
DROP FUNCTION IF EXISTS public.admin_get_user_activity(uuid, int, int);
CREATE OR REPLACE FUNCTION public.admin_get_user_activity(
  target_user_id uuid,
  activity_limit int DEFAULT 20,
  activity_offset int DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  created_at timestamptz,
  category text,
  action text,
  description text,
  target_type text,
  metadata jsonb,
  ip_address text,
  actor_id uuid,
  actor_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: admin access required';
  END IF;

  RETURN QUERY
  SELECT
    al.id,
    al.created_at,
    al.category,
    al.action,
    al.description,
    al.target_type,
    al.metadata,
    al.ip_address::text,
    al.actor_id,
    CASE
      WHEN al.actor_id IS NOT NULL AND al.actor_id != target_user_id
      THEN COALESCE(
        NULLIF(CONCAT_WS(' ', p.first_name, p.last_name), ''),
        'Unknown'
      )
      ELSE NULL
    END AS actor_name
  FROM public.activity_log al
  LEFT JOIN public.profiles p ON p.id = al.actor_id
  WHERE al.user_id = target_user_id
  ORDER BY al.created_at DESC
  LIMIT activity_limit
  OFFSET activity_offset;
END;
$$;
