-- Function to get users for admin management page
-- Joins profiles with auth.users to get email and auth metadata
-- Supports search, filtering, sorting, and pagination
CREATE OR REPLACE FUNCTION public.admin_get_users(
  search_query text DEFAULT NULL,
  role_filter text DEFAULT NULL,
  status_filter text DEFAULT NULL,
  joined_after timestamptz DEFAULT NULL,
  joined_before timestamptz DEFAULT NULL,
  sort_column text DEFAULT 'created_at',
  sort_order text DEFAULT 'asc',
  page_number int DEFAULT 1,
  page_size int DEFAULT 10,
  inactive_threshold_days int DEFAULT 30
)
RETURNS TABLE (
  id uuid,
  first_name text,
  last_name text,
  email text,
  avatar_url text,
  role text,
  status text,
  last_seen timestamptz,
  created_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  total_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  offset_val int;
  computed_status text;
BEGIN
  offset_val := (page_number - 1) * page_size;

  RETURN QUERY
  WITH filtered AS (
    SELECT
      p.id,
      p.first_name,
      p.last_name,
      au.email,
      p.avatar_url,
      p.role,
      p.status AS raw_status,
      p.last_seen,
      p.created_at,
      au.email_confirmed_at,
      au.last_sign_in_at,
      -- Compute effective status: suspended overrides, then check last_seen for inactive
      CASE
        WHEN p.status = 'suspended' THEN 'suspended'
        WHEN p.last_seen IS NULL THEN 'inactive'
        WHEN p.last_seen < (now() - (inactive_threshold_days || ' days')::interval) THEN 'inactive'
        ELSE 'active'
      END AS effective_status
    FROM public.profiles p
    INNER JOIN auth.users au ON au.id = p.id
    WHERE
      -- Search filter: match name or email
      (search_query IS NULL OR search_query = '' OR
        p.first_name ILIKE '%' || search_query || '%' OR
        p.last_name ILIKE '%' || search_query || '%' OR
        au.email ILIKE '%' || search_query || '%' OR
        (p.first_name || ' ' || p.last_name) ILIKE '%' || search_query || '%'
      )
      -- Role filter
      AND (role_filter IS NULL OR role_filter = '' OR p.role = role_filter)
      -- Date range filters
      AND (joined_after IS NULL OR p.created_at >= joined_after)
      AND (joined_before IS NULL OR p.created_at <= joined_before)
  ),
  status_filtered AS (
    SELECT * FROM filtered
    WHERE
      status_filter IS NULL OR status_filter = '' OR effective_status = status_filter
  ),
  counted AS (
    SELECT count(*) AS cnt FROM status_filtered
  )
  SELECT
    sf.id,
    sf.first_name,
    sf.last_name,
    sf.email,
    sf.avatar_url,
    sf.role,
    sf.effective_status AS status,
    sf.last_seen,
    sf.created_at,
    sf.email_confirmed_at,
    sf.last_sign_in_at,
    c.cnt AS total_count
  FROM status_filtered sf
  CROSS JOIN counted c
  ORDER BY
    CASE WHEN sort_column = 'name' AND sort_order = 'asc' THEN sf.first_name END ASC NULLS LAST,
    CASE WHEN sort_column = 'name' AND sort_order = 'desc' THEN sf.first_name END DESC NULLS LAST,
    CASE WHEN sort_column = 'email' AND sort_order = 'asc' THEN sf.email END ASC NULLS LAST,
    CASE WHEN sort_column = 'email' AND sort_order = 'desc' THEN sf.email END DESC NULLS LAST,
    CASE WHEN sort_column = 'role' AND sort_order = 'asc' THEN sf.role END ASC,
    CASE WHEN sort_column = 'role' AND sort_order = 'desc' THEN sf.role END DESC,
    CASE WHEN sort_column = 'status' AND sort_order = 'asc' THEN sf.effective_status END ASC,
    CASE WHEN sort_column = 'status' AND sort_order = 'desc' THEN sf.effective_status END DESC,
    CASE WHEN sort_column = 'last_seen' AND sort_order = 'asc' THEN sf.last_seen END ASC NULLS LAST,
    CASE WHEN sort_column = 'last_seen' AND sort_order = 'desc' THEN sf.last_seen END DESC NULLS LAST,
    CASE WHEN sort_column = 'created_at' AND sort_order = 'asc' THEN sf.created_at END ASC,
    CASE WHEN sort_column = 'created_at' AND sort_order = 'desc' THEN sf.created_at END DESC,
    sf.created_at ASC  -- default fallback
  LIMIT page_size
  OFFSET offset_val;
END;
$$;

-- Function to get a single user's full detail (for slide-over panel)
CREATE OR REPLACE FUNCTION public.admin_get_user_detail(user_id uuid)
RETURNS TABLE (
  id uuid,
  first_name text,
  last_name text,
  email text,
  avatar_url text,
  role text,
  status text,
  suspended_reason text,
  last_seen timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  raw_app_meta_data jsonb,
  raw_user_meta_data jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Verify caller is admin
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: admin access required';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.first_name,
    p.last_name,
    au.email,
    p.avatar_url,
    p.role,
    p.status,
    p.suspended_reason,
    p.last_seen,
    p.created_at,
    p.updated_at,
    au.email_confirmed_at,
    au.last_sign_in_at,
    au.raw_app_meta_data,
    au.raw_user_meta_data
  FROM public.profiles p
  INNER JOIN auth.users au ON au.id = p.id
  WHERE p.id = user_id;
END;
$$;

-- Function to get user activity from audit log
CREATE OR REPLACE FUNCTION public.admin_get_user_activity(
  target_user_id uuid,
  activity_limit int DEFAULT 20,
  activity_offset int DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  created_at timestamptz,
  ip_address text,
  action text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Verify caller is admin
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: admin access required';
  END IF;

  RETURN QUERY
  SELECT
    aal.id,
    aal.created_at,
    aal.ip::text AS ip_address,
    aal.action::text
  FROM auth.audit_log_entries aal
  WHERE
    -- Filter by actor_id (the user who performed the action)
    aal.actor_id = target_user_id
  ORDER BY aal.created_at DESC
  LIMIT activity_limit
  OFFSET activity_offset;
END;
$$;
