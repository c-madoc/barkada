-- RPC to accept an invite by token after OAuth sign-in.
-- Used when Google sign-in email doesn't match the invite email,
-- but we still want to track that the invite link was used.
-- The existing accept_invite_for_user() trigger handles the email-match case.

create or replace function public.accept_invite_by_token(p_token text)
returns json
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  invite_row record;
  inviter_name_val text;
  current_user_id uuid;
  current_user_email text;
  current_user_name text;
begin
  current_user_id := auth.uid();
  if current_user_id is null then
    return json_build_object('error', 'Not authenticated');
  end if;

  -- Get current user's email and name
  select email into current_user_email from auth.users where id = current_user_id;
  select coalesce(first_name, '') || ' ' || coalesce(last_name, '')
    into current_user_name
    from public.profiles where id = current_user_id;

  -- Find matching pending invite by token
  for invite_row in
    select * from public.invites
    where token = p_token
      and status = 'pending'
      and expires_at > now()
    limit 1
  loop
    -- Mark invite as accepted
    update public.invites
    set status = 'accepted',
        accepted_by = current_user_id,
        accepted_at = now()
    where id = invite_row.id
      and status = 'pending';

    -- If the email-match trigger already accepted this invite, skip
    if not found then
      return json_build_object('already_accepted', true);
    end if;

    -- Get inviter name
    select coalesce(first_name, 'Someone') into inviter_name_val
    from public.profiles where id = invite_row.invited_by;

    -- Notify the inviter
    insert into public.notifications (user_id, type, title, body, action_url, metadata)
    values (
      invite_row.invited_by,
      'social',
      'Invite accepted!',
      trim(current_user_name) || ' (' || current_user_email || ') accepted your invite.',
      null,
      json_build_object('invite_id', invite_row.id, 'accepted_by', current_user_id)::jsonb
    );

    -- Log activity
    insert into public.activity_log (user_id, actor_id, category, action, description, target_type, metadata)
    values (
      current_user_id,
      current_user_id,
      'invite',
      'accepted',
      'Accepted invite from ' || inviter_name_val,
      'invite',
      json_build_object('invite_id', invite_row.id, 'invited_by', invite_row.invited_by)::jsonb
    );

    return json_build_object('accepted', true, 'invite_id', invite_row.id);
  end loop;

  -- No matching invite found
  return json_build_object('error', 'Invalid or expired invite token');
end;
$$;

-- Grant access to authenticated users
grant execute on function public.accept_invite_by_token(text) to authenticated;
