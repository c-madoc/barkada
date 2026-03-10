create table ai_usage_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete set null,
  provider text not null,
  model text not null,
  input_tokens int,
  output_tokens int,
  estimated_cost numeric(10, 6),
  created_at timestamptz not null default now()
);

create index idx_ai_usage_log_user_id on ai_usage_log(user_id);
create index idx_ai_usage_log_created_at on ai_usage_log(created_at);

alter table ai_usage_log enable row level security;

create policy "Users can view own usage"
  on ai_usage_log for select
  using (auth.uid() = user_id);

create policy "Admins can view all usage"
  on ai_usage_log for select
  using (
    exists (
      select 1 from profiles
      where profiles.id = auth.uid()
      and profiles.role = 'admin'
    )
  );
