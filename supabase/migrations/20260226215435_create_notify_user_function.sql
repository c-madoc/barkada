create or replace function public.notify_user(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_action_url text default null,
  p_metadata jsonb default '{}'
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_notification_id uuid;
begin
  insert into public.notifications (user_id, type, title, body, action_url, metadata)
  values (p_user_id, p_type, p_title, p_body, p_action_url, p_metadata)
  returning id into v_notification_id;

  return v_notification_id;
end;
$$;
