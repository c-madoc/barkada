-- Add optional name fields to invites table
alter table public.invites add column first_name text;
alter table public.invites add column last_name text;

-- Update create_invite to accept name params (new signature with 4 params)
-- Drop old 2-param version first to avoid overload conflicts
drop function if exists public.create_invite(text, text);

create or replace function public.create_invite(
  p_email text,
  p_role text default 'user',
  p_first_name text default null,
  p_last_name text default null
)
returns json
language plpgsql
security definer
set search_path = 'public, extensions'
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

  -- Create invite (now with optional name fields)
  insert into public.invites (token, invited_by, email, role, first_name, last_name, expires_at)
  values (new_token, caller_id, lower(p_email), p_role, nullif(trim(p_first_name), ''), nullif(trim(p_last_name), ''), now() + (expiry_days || ' days')::interval)
  returning id into new_invite_id;

  -- Log activity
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

-- Update validate_invite_token to return invitee name fields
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
    'role', invite_row.role,
    'first_name', invite_row.first_name,
    'last_name', invite_row.last_name
  );
end;
$$;

-- Drop and recreate admin_get_invites with new return type (includes invitee name fields)
drop function if exists public.admin_get_invites(text, text, int, int);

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
  first_name text,
  last_name text,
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
    f.first_name, f.last_name,
    f.expires_at, f.accepted_at, f.created_at,
    count(*) over() as total_count
  from filtered f
  order by f.created_at desc
  limit page_size
  offset (page_number - 1) * page_size;
end;
$$;
