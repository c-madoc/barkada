-- Validate an invite token (public access for landing page)
create or replace function public.validate_invite_token(p_token text)
returns json
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  invite_row record;
  inviter_name text;
begin
  select * into invite_row
  from public.invites
  where token = p_token
    and status = 'pending'
    and expires_at > now();

  if invite_row is null then
    return json_build_object('valid', false);
  end if;

  select coalesce(first_name || ' ' || last_name, first_name, 'Someone')
  into inviter_name
  from public.profiles
  where id = invite_row.invited_by;

  return json_build_object(
    'valid', true,
    'email', invite_row.email,
    'inviter_name', inviter_name,
    'role', invite_row.role
  );
end;
$$;

-- Grant public access to validate_invite_token (used on landing page before auth)
grant execute on function public.validate_invite_token(text) to anon;
grant execute on function public.validate_invite_token(text) to authenticated;

-- Create an invite (handles validation, rate limiting, token generation)
create or replace function public.create_invite(
  p_email text,
  p_role text default 'user'
)
returns json
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  caller_id uuid := auth.uid();
  caller_role text;
  caller_status text;
  invites_enabled boolean;
  expiry_days int;
  limit_count int;
  limit_period_days int;
  recent_count int;
  new_token text;
  new_invite_id uuid;
begin
  -- Get caller info
  select role, status into caller_role, caller_status
  from public.profiles where id = caller_id;

  if caller_status = 'suspended' then
    return json_build_object('error', 'Your account is suspended');
  end if;

  -- Non-admins can only invite as 'user'
  if caller_role != 'admin' and p_role != 'user' then
    return json_build_object('error', 'Only admins can assign roles');
  end if;

  -- Check if invites are enabled (admins bypass)
  if caller_role != 'admin' then
    select coalesce((select value::boolean from public.app_settings where key = 'invites_enabled'), true)
    into invites_enabled;

    if not invites_enabled then
      return json_build_object('error', 'Invites are currently disabled');
    end if;
  end if;

  -- Check if email is already a member
  if exists (select 1 from auth.users where email = lower(p_email)) then
    return json_build_object('error', 'This email is already registered');
  end if;

  -- Check for duplicate pending invite from same sender
  if exists (
    select 1 from public.invites
    where invited_by = caller_id
      and email = lower(p_email)
      and status = 'pending'
      and expires_at > now()
  ) then
    return json_build_object('error', 'You already have a pending invite for this email');
  end if;

  -- Rate limit check (admins bypass)
  if caller_role != 'admin' then
    select coalesce((select value::int from public.app_settings where key = 'invite_limit_count'), 10)
    into limit_count;

    select coalesce((select value::int from public.app_settings where key = 'invite_limit_period_days'), 30)
    into limit_period_days;

    -- Count ALL invites in period (including revoked - prevents send-revoke-repeat abuse)
    select count(*) into recent_count
    from public.invites
    where invited_by = caller_id
      and created_at > now() - (limit_period_days || ' days')::interval;

    if recent_count >= limit_count then
      return json_build_object('error', 'You have reached your invite limit. Try again later.');
    end if;
  end if;

  -- Get expiry days setting
  select coalesce((select value::int from public.app_settings where key = 'invite_expiry_days'), 7)
  into expiry_days;

  -- Generate token
  new_token := encode(gen_random_bytes(32), 'hex');

  -- Create invite
  insert into public.invites (token, invited_by, email, role, expires_at)
  values (new_token, caller_id, lower(p_email), p_role, now() + (expiry_days || ' days')::interval)
  returning id into new_invite_id;

  -- Log activity (uses wrapper function; auth.uid() == caller_id so auth check passes)
  perform public.log_activity(
    caller_id,
    caller_id,
    'invite',
    'sent',
    'Invite sent to ' || p_email,
    'invite',
    json_build_object('invite_id', new_invite_id, 'email', p_email, 'role', p_role)::jsonb
  );

  return json_build_object(
    'id', new_invite_id,
    'token', new_token,
    'email', lower(p_email),
    'expires_at', (now() + (expiry_days || ' days')::interval)::text
  );
end;
$$;

-- Accept an invite (called after signup, matches by email)
-- Uses direct INSERTs for notifications and activity_log to avoid
-- auth permission checks in wrapper functions (new user is not admin).
create or replace function public.accept_invite_for_user()
returns trigger
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  invite_row record;
  inviter_name_val text;
  new_user_email text;
begin
  -- Get new user's email
  select email into new_user_email from auth.users where id = new.id;

  -- Find matching pending invite
  select * into invite_row
  from public.invites
  where email = new_user_email
    and status = 'pending'
    and expires_at > now()
  order by created_at desc
  limit 1;

  if invite_row is not null then
    -- Mark invite as accepted
    update public.invites
    set status = 'accepted',
        accepted_by = new.id,
        accepted_at = now()
    where id = invite_row.id;

    -- Get inviter name for activity log
    select coalesce(first_name, 'Someone') into inviter_name_val
    from public.profiles where id = invite_row.invited_by;

    -- Notify the inviter (direct INSERT to bypass auth check -- new user is not admin)
    insert into public.notifications (user_id, type, title, body, action_url, metadata)
    values (
      invite_row.invited_by,
      'social',
      'Invite accepted!',
      coalesce(new.first_name, '') || ' ' || coalesce(new.last_name, '') || ' (' || new_user_email || ') accepted your invite.',
      null,
      json_build_object('invite_id', invite_row.id, 'accepted_by', new.id)::jsonb
    );

    -- Log activity (direct INSERT to bypass auth check -- new user is not admin)
    insert into public.activity_log (user_id, actor_id, category, action, description, target_type, metadata)
    values (
      new.id,
      new.id,
      'invite',
      'accepted',
      'Accepted invite from ' || inviter_name_val,
      'invite',
      json_build_object('invite_id', invite_row.id, 'invited_by', invite_row.invited_by)::jsonb
    );
  end if;

  return new;
end;
$$;

-- Drop trigger if it exists, then create
drop trigger if exists on_profile_created_accept_invite on public.profiles;

create trigger on_profile_created_accept_invite
  after insert on public.profiles
  for each row
  execute function public.accept_invite_for_user();

-- Get invite stats for a user (remaining count, accepted count)
create or replace function public.get_invite_stats()
returns json
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  caller_id uuid := auth.uid();
  limit_count int;
  limit_period_days int;
  recent_count int;
  accepted_count int;
begin
  select coalesce((select value::int from public.app_settings where key = 'invite_limit_count'), 10)
  into limit_count;

  select coalesce((select value::int from public.app_settings where key = 'invite_limit_period_days'), 30)
  into limit_period_days;

  select count(*) into recent_count
  from public.invites
  where invited_by = caller_id
    and created_at > now() - (limit_period_days || ' days')::interval;

  select count(*) into accepted_count
  from public.invites
  where invited_by = caller_id
    and status = 'accepted';

  return json_build_object(
    'used', recent_count,
    'limit', limit_count,
    'remaining', greatest(0, limit_count - recent_count),
    'period_days', limit_period_days,
    'accepted_total', accepted_count
  );
end;
$$;

-- Admin: get all invites with inviter names (paginated)
create or replace function public.admin_get_invites(
  search_query text default null,
  status_filter text default null,
  page_number int default 1,
  page_size int default 20
)
returns table (
  id uuid,
  token text,
  invited_by uuid,
  inviter_first_name text,
  inviter_last_name text,
  email text,
  role text,
  status text,
  accepted_by uuid,
  accepted_by_first_name text,
  accepted_by_last_name text,
  expires_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
security definer
set search_path = 'public'
as $$
begin
  return query
  with filtered as (
    select i.*,
      p.first_name as p_first_name,
      p.last_name as p_last_name,
      ap.first_name as ap_first_name,
      ap.last_name as ap_last_name
    from public.invites i
    join public.profiles p on p.id = i.invited_by
    left join public.profiles ap on ap.id = i.accepted_by
    where (search_query is null or i.email ilike '%' || search_query || '%')
      and (status_filter is null or i.status = status_filter)
  )
  select
    f.id, f.token, f.invited_by,
    f.p_first_name, f.p_last_name,
    f.email, f.role, f.status,
    f.accepted_by, f.ap_first_name, f.ap_last_name,
    f.expires_at, f.accepted_at, f.created_at,
    count(*) over() as total_count
  from filtered f
  order by f.created_at desc
  limit page_size
  offset (page_number - 1) * page_size;
end;
$$;
