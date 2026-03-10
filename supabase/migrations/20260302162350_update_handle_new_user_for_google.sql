-- Update handle_new_user() to support Google OAuth metadata
-- Google provides: full_name, avatar_url (not first_name/last_name)
-- Email signup provides: first_name, last_name (no avatar_url)

create or replace function public.handle_new_user()
returns trigger as $$
declare
  user_count int;
begin
  select count(*) into user_count from public.profiles;

  insert into public.profiles (id, first_name, last_name, avatar_url, role)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'first_name',
      split_part(coalesce(new.raw_user_meta_data ->> 'full_name', ''), ' ', 1)
    ),
    coalesce(
      new.raw_user_meta_data ->> 'last_name',
      nullif(
        trim(
          substr(
            coalesce(new.raw_user_meta_data ->> 'full_name', ''),
            strpos(coalesce(new.raw_user_meta_data ->> 'full_name', ''), ' ') + 1
          )
        ),
        ''
      )
    ),
    new.raw_user_meta_data ->> 'avatar_url',
    case when user_count = 0 then 'admin' else 'user' end
  );
  return new;
end;
$$ language plpgsql security definer;
