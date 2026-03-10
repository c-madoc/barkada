create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  expo_push_token text not null unique,
  device_name text,
  created_at timestamptz not null default now()
);

create index idx_push_tokens_user on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;

create policy "Users can view own push tokens"
  on public.push_tokens for select
  using (user_id = auth.uid());

create policy "Users can insert own push tokens"
  on public.push_tokens for insert
  with check (user_id = auth.uid());

create policy "Users can delete own push tokens"
  on public.push_tokens for delete
  using (user_id = auth.uid());
