-- Read-only SQL execution for agent tools.
-- SECURITY DEFINER so the function can read information_schema and data tables.
-- Only admins can call this function (checked at start).
CREATE OR REPLACE FUNCTION agent_execute_readonly_sql(sql_query TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result JSONB;
  row_data JSONB;
  rows JSONB := '[]'::JSONB;
  row_count INTEGER := 0;
  rec RECORD;
BEGIN
  -- Only admins can execute
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied: admin role required';
  END IF;

  -- Execute within a read-only transaction
  SET LOCAL default_transaction_read_only = on;

  FOR rec IN EXECUTE sql_query
  LOOP
    rows := rows || to_jsonb(rec);
    row_count := row_count + 1;
  END LOOP;

  RETURN jsonb_build_object('rows', rows, 'row_count', row_count);
END;
$$;

-- Write SQL execution for agent tools (INSERT/UPDATE/DELETE only).
-- SECURITY DEFINER with admin check.
CREATE OR REPLACE FUNCTION agent_execute_mutate_sql(sql_query TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  affected INTEGER;
  upper_sql TEXT;
BEGIN
  -- Only admins can execute
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied: admin role required';
  END IF;

  -- Validate statement type
  upper_sql := upper(trim(sql_query));
  IF upper_sql NOT LIKE 'INSERT%' AND upper_sql NOT LIKE 'UPDATE%' AND upper_sql NOT LIKE 'DELETE%' THEN
    RAISE EXCEPTION 'Only INSERT, UPDATE, and DELETE statements are allowed';
  END IF;

  -- Block dangerous keywords
  IF upper_sql LIKE '%DROP %' OR upper_sql LIKE '%TRUNCATE %' OR upper_sql LIKE '%ALTER %'
     OR upper_sql LIKE '%CREATE %' OR upper_sql LIKE '%GRANT %' OR upper_sql LIKE '%REVOKE %' THEN
    RAISE EXCEPTION 'Statement contains blocked keywords';
  END IF;

  EXECUTE sql_query;
  GET DIAGNOSTICS affected = ROW_COUNT;

  RETURN jsonb_build_object('row_count', affected);
END;
$$;
