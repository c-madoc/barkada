create or replace function public.handle_role_change_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if OLD.role is distinct from NEW.role then
    perform notify_user(
      NEW.id,
      'admin',
      'Role Updated',
      'Your role has been changed to ' || NEW.role || '.',
      '/settings/account',
      jsonb_build_object('old_role', OLD.role, 'new_role', NEW.role)
    );
  end if;
  return NEW;
end;
$$;

create trigger on_role_change_notification
  after update of role on public.profiles
  for each row
  execute function public.handle_role_change_notification();

create or replace function public.handle_status_change_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if OLD.status is distinct from NEW.status then
    if NEW.status = 'suspended' then
      perform notify_user(
        NEW.id,
        'admin',
        'Account Suspended',
        'Your account has been suspended.' ||
          case when NEW.suspended_reason is not null
            then ' Reason: ' || NEW.suspended_reason
            else ''
          end,
        null,
        jsonb_build_object('reason', NEW.suspended_reason)
      );
    elsif NEW.status = 'active' and OLD.status = 'suspended' then
      perform notify_user(
        NEW.id,
        'admin',
        'Account Reactivated',
        'Your account has been reactivated.',
        '/dashboard',
        '{}'::jsonb
      );
    end if;
  end if;
  return NEW;
end;
$$;

create trigger on_status_change_notification
  after update of status on public.profiles
  for each row
  execute function public.handle_status_change_notification();
