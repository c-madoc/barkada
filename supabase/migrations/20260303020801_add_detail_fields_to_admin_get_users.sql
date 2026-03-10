-- Add suspended_reason and raw_app_meta_data to admin_get_users so the
-- user detail panel can render instantly without a separate fetch.
DROP FUNCTION IF EXISTS public.admin_get_users(text, text, text, timestamptz, timestamptz, text, text, int, int, int);

CREATE FUNCTION public.admin_get_users(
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
  suspended_reason text,
  last_seen timestamptz,
  created_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  raw_app_meta_data jsonb,
  total_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  offset_val int;
BEGIN
  offset_val := (page_number - 1) * page_size;

  RETURN QUERY
  WITH filtered AS (
    SELECT
      p.id AS user_id,
      p.first_name AS user_first_name,
      p.last_name AS user_last_name,
      au.email::text AS user_email,
      p.avatar_url AS user_avatar_url,
      p.role AS user_role,
      p.suspended_reason AS user_suspended_reason,
      p.last_seen AS user_last_seen,
      p.created_at AS user_created_at,
      au.email_confirmed_at AS user_email_confirmed_at,
      au.last_sign_in_at AS user_last_sign_in_at,
      au.raw_app_meta_data AS user_raw_app_meta_data,
      CASE
        WHEN p.status = 'suspended' THEN 'suspended'
        WHEN p.last_seen IS NULL THEN 'inactive'
        WHEN p.last_seen < (now() - (inactive_threshold_days || ' days')::interval) THEN 'inactive'
        ELSE 'active'
      END AS effective_status
    FROM public.profiles p
    INNER JOIN auth.users au ON au.id = p.id
    WHERE
      (search_query IS NULL OR search_query = '' OR
        p.first_name ILIKE '%' || search_query || '%' OR
        p.last_name ILIKE '%' || search_query || '%' OR
        au.email ILIKE '%' || search_query || '%' OR
        (p.first_name || ' ' || p.last_name) ILIKE '%' || search_query || '%'
      )
      AND (role_filter IS NULL OR role_filter = '' OR p.role = role_filter)
      AND (joined_after IS NULL OR p.created_at >= joined_after)
      AND (joined_before IS NULL OR p.created_at <= joined_before)
  ),
  status_filtered AS (
    SELECT * FROM filtered
    WHERE status_filter IS NULL OR status_filter = '' OR effective_status = status_filter
  ),
  counted AS (
    SELECT count(*) AS cnt FROM status_filtered
  )
  SELECT
    sf.user_id,
    sf.user_first_name,
    sf.user_last_name,
    sf.user_email,
    sf.user_avatar_url,
    sf.user_role,
    sf.effective_status,
    sf.user_suspended_reason,
    sf.user_last_seen,
    sf.user_created_at,
    sf.user_email_confirmed_at,
    sf.user_last_sign_in_at,
    sf.user_raw_app_meta_data,
    c.cnt
  FROM status_filtered sf
  CROSS JOIN counted c
  ORDER BY
    CASE WHEN sort_column = 'name' AND sort_order = 'asc' THEN sf.user_first_name END ASC NULLS LAST,
    CASE WHEN sort_column = 'name' AND sort_order = 'desc' THEN sf.user_first_name END DESC NULLS LAST,
    CASE WHEN sort_column = 'email' AND sort_order = 'asc' THEN sf.user_email END ASC NULLS LAST,
    CASE WHEN sort_column = 'email' AND sort_order = 'desc' THEN sf.user_email END DESC NULLS LAST,
    CASE WHEN sort_column = 'role' AND sort_order = 'asc' THEN sf.user_role END ASC,
    CASE WHEN sort_column = 'role' AND sort_order = 'desc' THEN sf.user_role END DESC,
    CASE WHEN sort_column = 'status' AND sort_order = 'asc' THEN sf.effective_status END ASC,
    CASE WHEN sort_column = 'status' AND sort_order = 'desc' THEN sf.effective_status END DESC,
    CASE WHEN sort_column = 'last_seen' AND sort_order = 'asc' THEN sf.user_last_seen END ASC NULLS LAST,
    CASE WHEN sort_column = 'last_seen' AND sort_order = 'desc' THEN sf.user_last_seen END DESC NULLS LAST,
    CASE WHEN sort_column = 'created_at' AND sort_order = 'asc' THEN sf.user_created_at END ASC,
    CASE WHEN sort_column = 'created_at' AND sort_order = 'desc' THEN sf.user_created_at END DESC,
    sf.user_created_at ASC
  LIMIT page_size
  OFFSET offset_val;
END;
$$;
