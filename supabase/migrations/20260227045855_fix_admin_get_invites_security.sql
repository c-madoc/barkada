-- Drop existing function (return type changed — token removed)
drop function if exists public.admin_get_invites(text, text, int, int);

-- Recreate with admin guard and without token in return type
create or replace function public.admin_get_invites(
  search_query text default null,
  status_filter text default null,
  page_number int default 1,
  page_size int default 20
)
returns table (
  id uuid,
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
  -- Security: only admins can call this
  if not public.is_admin() then
    raise exception 'Unauthorized: admin access required';
  end if;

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
    f.id, f.invited_by,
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
