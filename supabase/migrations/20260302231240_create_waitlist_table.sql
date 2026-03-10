-- Waitlist table for collecting signups when allow_signups is disabled
create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  first_name text not null,
  last_name text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  token text unique,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

-- Unique constraint on email (case-insensitive)
create unique index waitlist_email_unique on public.waitlist (lower(email));

-- Index for admin queries
create index waitlist_status_idx on public.waitlist (status);
create index waitlist_created_at_idx on public.waitlist (created_at desc);

-- Enable RLS
alter table public.waitlist enable row level security;

-- Anon users can join the waitlist (insert only)
create policy "Anyone can join the waitlist"
  on public.waitlist for insert
  with check (
    status = 'pending'
    and token is null
    and approved_by is null
    and approved_at is null
  );

-- Admins can view all waitlist entries
create policy "Admins can view waitlist"
  on public.waitlist for select
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
      and profiles.role = 'admin'
    )
  );

-- Admins can update waitlist entries (approve/reject)
create policy "Admins can update waitlist"
  on public.waitlist for update
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
      and profiles.role = 'admin'
    )
  );

-- Waitlist token validation: allow anyone to look up approved entries by token
-- (needed for the signup page to validate waitlist_token param)
create policy "Anyone can validate a waitlist token"
  on public.waitlist for select
  using (
    token is not null
    and status = 'approved'
  );
