-- When a new user signs up, check if they were on the waitlist
-- and mark their entry accordingly
create or replace function public.handle_waitlist_signup()
returns trigger as $$
begin
  update public.waitlist
  set status = 'approved'
  where lower(email) = lower(
    (select email from auth.users where id = new.id)
  )
  and status = 'pending';

  return new;
end;
$$ language plpgsql security definer;

create trigger on_profile_created_check_waitlist
  after insert on public.profiles
  for each row
  execute function public.handle_waitlist_signup();
