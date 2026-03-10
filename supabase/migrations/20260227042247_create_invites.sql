-- Invites table
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  token text unique not null,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  email text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'expired', 'revoked')),
  accepted_by uuid references public.profiles(id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

-- Indexes
create index idx_invites_token on public.invites (token);
create index idx_invites_email_status on public.invites (email, status);
create index idx_invites_invited_by_created on public.invites (invited_by, created_at desc);
create index idx_invites_status_expires on public.invites (status, expires_at) where status = 'pending';

-- RLS
alter table public.invites enable row level security;

-- Users can view their own invites
create policy "Users can view own invites"
  on public.invites for select
  using (invited_by = auth.uid());

-- Users can create invites
create policy "Users can create invites"
  on public.invites for insert
  with check (invited_by = auth.uid());

-- Users can revoke their own pending invites
create policy "Users can revoke own pending invites"
  on public.invites for update
  using (invited_by = auth.uid() and status = 'pending')
  with check (status = 'revoked');

-- Admins can view all invites
create policy "Admins can view all invites"
  on public.invites for select
  using (public.is_admin());

-- Admins can update any invite
create policy "Admins can update any invite"
  on public.invites for update
  using (public.is_admin());

-- Admins can create invites with any role
create policy "Admins can create invites"
  on public.invites for insert
  with check (public.is_admin());
