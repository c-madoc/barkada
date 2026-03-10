# Invite System Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a cross-platform invite system with magic links, referral tracking, rate limiting, and admin controls.

**Architecture:** Database-first approach. `invites` table with RLS. Server actions for web, direct Supabase calls for mobile. Trigger.dev for email delivery and expiry cleanup. Admin-configurable rate limits and toggles stored in existing `app_settings` table.

**Tech Stack:** Supabase (Postgres, RLS, triggers, cron), Next.js 16 server actions, Expo Router, Trigger.dev v3, React Email, Resend, ShadCN UI, NativeWind.

---

### Task 1: Shared Types

**Files:**
- Modify: `packages/shared/src/types/index.ts`

**Step 1: Add invite types to shared package**

Add to the bottom of `packages/shared/src/types/index.ts`:

```ts
export type InviteStatus = "pending" | "accepted" | "expired" | "revoked";

export interface Invite {
  id: string;
  token: string;
  invited_by: string;
  email: string;
  role: string;
  status: InviteStatus;
  accepted_by: string | null;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
  // Joined fields (from queries)
  inviter_name?: string;
  accepted_by_name?: string;
}
```

**Step 2: Verify build**

Run: `cd packages/shared && npm run build`
Expected: Success, no errors

**Step 3: Commit**

```bash
git add packages/shared/src/types/index.ts
git commit -m "feat(shared): add Invite and InviteStatus types"
```

---

### Task 2: Database Migration — Invites Table

**Files:**
- Create: `supabase/migrations/<timestamp>_create_invites.sql` (via `mcp__supabase__apply_migration`)

**Step 1: Apply migration**

Use `mcp__supabase__apply_migration` with name `create_invites` and the following SQL:

```sql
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
```

**Step 2: Verify table exists**

Run: `select column_name, data_type from information_schema.columns where table_name = 'invites' order by ordinal_position;`
Expected: All columns present

**Step 3: Commit the migration file**

```bash
git add supabase/migrations/*_create_invites.sql
git commit -m "feat(db): create invites table with RLS policies"
```

---

### Task 3: Database Migration — Helper Functions

**Files:**
- Create: migration via `mcp__supabase__apply_migration`

**Step 1: Apply migration for invite helper functions**

Use `mcp__supabase__apply_migration` with name `create_invite_functions` and the following SQL:

```sql
-- Validate an invite token (public access for landing page)
create or replace function public.validate_invite_token(p_token text)
returns json
language plpgsql
security definer
as $$
declare
  invite_row record;
  inviter_name text;
begin
  select * into invite_row
  from public.invites
  where token = p_token
    and status = 'pending'
    and expires_at > now();

  if invite_row is null then
    return json_build_object('valid', false);
  end if;

  select coalesce(first_name || ' ' || last_name, first_name, 'Someone')
  into inviter_name
  from public.profiles
  where id = invite_row.invited_by;

  return json_build_object(
    'valid', true,
    'email', invite_row.email,
    'inviter_name', inviter_name,
    'role', invite_row.role
  );
end;
$$;

-- Grant public access to validate_invite_token (used on landing page before auth)
grant execute on function public.validate_invite_token(text) to anon;
grant execute on function public.validate_invite_token(text) to authenticated;

-- Create an invite (handles validation, rate limiting, token generation)
create or replace function public.create_invite(
  p_email text,
  p_role text default 'user'
)
returns json
language plpgsql
security definer
as $$
declare
  caller_id uuid := auth.uid();
  caller_role text;
  caller_status text;
  invites_enabled boolean;
  expiry_days int;
  limit_count int;
  limit_period_days int;
  recent_count int;
  new_token text;
  new_invite_id uuid;
begin
  -- Get caller info
  select role, status into caller_role, caller_status
  from public.profiles where id = caller_id;

  if caller_status = 'suspended' then
    return json_build_object('error', 'Your account is suspended');
  end if;

  -- Non-admins can only invite as 'user'
  if caller_role != 'admin' and p_role != 'user' then
    return json_build_object('error', 'Only admins can assign roles');
  end if;

  -- Check if invites are enabled (admins bypass)
  if caller_role != 'admin' then
    select coalesce((select value::boolean from public.app_settings where key = 'invites_enabled'), true)
    into invites_enabled;

    if not invites_enabled then
      return json_build_object('error', 'Invites are currently disabled');
    end if;
  end if;

  -- Check if email is already a member
  if exists (select 1 from auth.users where email = lower(p_email)) then
    return json_build_object('error', 'This email is already registered');
  end if;

  -- Check for duplicate pending invite from same sender
  if exists (
    select 1 from public.invites
    where invited_by = caller_id
      and email = lower(p_email)
      and status = 'pending'
      and expires_at > now()
  ) then
    return json_build_object('error', 'You already have a pending invite for this email');
  end if;

  -- Rate limit check (admins bypass)
  if caller_role != 'admin' then
    select coalesce((select value::int from public.app_settings where key = 'invite_limit_count'), 10)
    into limit_count;

    select coalesce((select value::int from public.app_settings where key = 'invite_limit_period_days'), 30)
    into limit_period_days;

    -- Count ALL invites in period (including revoked)
    select count(*) into recent_count
    from public.invites
    where invited_by = caller_id
      and created_at > now() - (limit_period_days || ' days')::interval;

    if recent_count >= limit_count then
      return json_build_object('error', 'You have reached your invite limit. Try again later.');
    end if;
  end if;

  -- Get expiry days setting
  select coalesce((select value::int from public.app_settings where key = 'invite_expiry_days'), 7)
  into expiry_days;

  -- Generate token
  new_token := encode(gen_random_bytes(32), 'hex');

  -- Create invite
  insert into public.invites (token, invited_by, email, role, expires_at)
  values (new_token, caller_id, lower(p_email), p_role, now() + (expiry_days || ' days')::interval)
  returning id into new_invite_id;

  -- Log activity
  perform public.log_activity(
    caller_id,
    caller_id,
    'invite',
    'sent',
    'Invite sent to ' || p_email,
    'invite',
    json_build_object('invite_id', new_invite_id, 'email', p_email, 'role', p_role)::jsonb
  );

  return json_build_object(
    'id', new_invite_id,
    'token', new_token,
    'email', lower(p_email),
    'expires_at', (now() + (expiry_days || ' days')::interval)::text
  );
end;
$$;

-- Accept an invite (called after signup, matches by email)
create or replace function public.accept_invite_for_user()
returns trigger
language plpgsql
security definer
as $$
declare
  invite_row record;
  inviter_name_val text;
begin
  -- Find matching pending invite
  select * into invite_row
  from public.invites
  where email = (select email from auth.users where id = new.id)
    and status = 'pending'
    and expires_at > now()
  order by created_at desc
  limit 1;

  if invite_row is not null then
    -- Mark invite as accepted
    update public.invites
    set status = 'accepted',
        accepted_by = new.id,
        accepted_at = now()
    where id = invite_row.id;

    -- Notify the inviter
    select coalesce(first_name, 'Someone') into inviter_name_val
    from public.profiles where id = invite_row.invited_by;

    perform public.notify_user(
      invite_row.invited_by,
      'social',
      'Invite accepted!',
      new.first_name || ' ' || new.last_name || ' (' || (select email from auth.users where id = new.id) || ') accepted your invite.',
      null,
      json_build_object('invite_id', invite_row.id, 'accepted_by', new.id)::jsonb
    );

    -- Log activity
    perform public.log_activity(
      new.id,
      new.id,
      'invite',
      'accepted',
      'Accepted invite from ' || inviter_name_val,
      'invite',
      json_build_object('invite_id', invite_row.id, 'invited_by', invite_row.invited_by)::jsonb
    );
  end if;

  return new;
end;
$$;

create trigger on_profile_created_accept_invite
  after insert on public.profiles
  for each row
  execute function public.accept_invite_for_user();

-- Get invite stats for a user (remaining count, accepted count)
create or replace function public.get_invite_stats()
returns json
language plpgsql
security definer
as $$
declare
  caller_id uuid := auth.uid();
  limit_count int;
  limit_period_days int;
  recent_count int;
  accepted_count int;
begin
  select coalesce((select value::int from public.app_settings where key = 'invite_limit_count'), 10)
  into limit_count;

  select coalesce((select value::int from public.app_settings where key = 'invite_limit_period_days'), 30)
  into limit_period_days;

  select count(*) into recent_count
  from public.invites
  where invited_by = caller_id
    and created_at > now() - (limit_period_days || ' days')::interval;

  select count(*) into accepted_count
  from public.invites
  where invited_by = caller_id
    and status = 'accepted';

  return json_build_object(
    'used', recent_count,
    'limit', limit_count,
    'remaining', greatest(0, limit_count - recent_count),
    'period_days', limit_period_days,
    'accepted_total', accepted_count
  );
end;
$$;

-- Admin: get all invites with inviter names (paginated)
create or replace function public.admin_get_invites(
  search_query text default null,
  status_filter text default null,
  page_number int default 1,
  page_size int default 20
)
returns table (
  id uuid,
  token text,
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
as $$
begin
  return query
  with filtered as (
    select i.*,
      p.first_name as inviter_first_name,
      p.last_name as inviter_last_name,
      ap.first_name as accepted_by_first_name,
      ap.last_name as accepted_by_last_name
    from public.invites i
    join public.profiles p on p.id = i.invited_by
    left join public.profiles ap on ap.id = i.accepted_by
    where (search_query is null or i.email ilike '%' || search_query || '%')
      and (status_filter is null or i.status = status_filter)
  )
  select
    f.id, f.token, f.invited_by,
    f.inviter_first_name, f.inviter_last_name,
    f.email, f.role, f.status,
    f.accepted_by, f.accepted_by_first_name, f.accepted_by_last_name,
    f.expires_at, f.accepted_at, f.created_at,
    count(*) over() as total_count
  from filtered f
  order by f.created_at desc
  limit page_size
  offset (page_number - 1) * page_size;
end;
$$;
```

**Step 2: Verify functions exist**

Run: `select routine_name from information_schema.routines where routine_schema = 'public' and routine_name like '%invite%';`
Expected: `validate_invite_token`, `create_invite`, `accept_invite_for_user`, `get_invite_stats`, `admin_get_invites`

**Step 3: Commit**

```bash
git add supabase/migrations/*_create_invite_functions.sql
git commit -m "feat(db): add invite helper functions, acceptance trigger, and admin queries"
```

---

### Task 4: Database Migration — App Settings Defaults

**Files:**
- Modify: `apps/web/src/features/admin/settings-defaults.ts`

**Step 1: Apply migration to seed invite settings**

Use `mcp__supabase__apply_migration` with name `seed_invite_settings`:

```sql
insert into public.app_settings (key, value) values
  ('invites_enabled', 'true'::jsonb),
  ('invite_expiry_days', '7'::jsonb),
  ('invite_limit_count', '10'::jsonb),
  ('invite_limit_period_days', '30'::jsonb)
on conflict (key) do nothing;
```

**Step 2: Add defaults to web app settings-defaults.ts**

Add to the bottom of `APP_SETTINGS_DEFAULTS` in `apps/web/src/features/admin/settings-defaults.ts`:

```ts
  // Invites
  invites_enabled: true,
  invite_expiry_days: 7,
  invite_limit_count: 10,
  invite_limit_period_days: 30,
```

**Step 3: Commit**

```bash
git add supabase/migrations/*_seed_invite_settings.sql apps/web/src/features/admin/settings-defaults.ts
git commit -m "feat(db): seed invite app_settings defaults"
```

---

### Task 5: Trigger.dev — Send Invite Email Task

**Files:**
- Create: `trigger/send-invite-email.ts`
- Create: `apps/web/src/emails/invite.tsx`

**Step 1: Create the invite email template**

Create `apps/web/src/emails/invite.tsx`:

```tsx
import { Heading, Text, Button, Section } from "@react-email/components";
import { EmailLayout } from "./components/layout";
import { APP_NAME } from "@/lib/config";

type InviteEmailProps = {
  inviterName: string;
  inviteUrl: string;
  expiresAt: string;
};

export function InviteEmail({ inviterName, inviteUrl, expiresAt }: InviteEmailProps) {
  const expiryDate = new Date(expiresAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <EmailLayout preview={`${inviterName} invited you to join ${APP_NAME}`}>
      <Heading as="h1" style={heading}>
        You&apos;re invited!
      </Heading>
      <Text style={paragraph}>
        <strong>{inviterName}</strong> has invited you to join{" "}
        <strong>{APP_NAME}</strong>.
      </Text>
      <Section style={buttonContainer}>
        <Button style={button} href={inviteUrl}>
          Accept Invite
        </Button>
      </Section>
      <Text style={footnote}>
        This invite expires on {expiryDate}. If you didn&apos;t expect this
        email, you can safely ignore it.
      </Text>
    </EmailLayout>
  );
}

const heading = {
  fontSize: "24px",
  fontWeight: "bold" as const,
  color: "#1a1a1a",
  margin: "0 0 16px",
};

const paragraph = {
  fontSize: "16px",
  lineHeight: "26px",
  color: "#484848",
  margin: "0 0 24px",
};

const buttonContainer = {
  textAlign: "center" as const,
  margin: "0 0 24px",
};

const button = {
  backgroundColor: "#18181b",
  borderRadius: "6px",
  color: "#ffffff",
  fontSize: "16px",
  fontWeight: "bold" as const,
  textDecoration: "none",
  textAlign: "center" as const,
  display: "inline-block",
  padding: "12px 24px",
};

const footnote = {
  fontSize: "13px",
  lineHeight: "20px",
  color: "#898989",
  margin: "0",
};
```

**Step 2: Create the Trigger.dev task**

Create `trigger/send-invite-email.ts`:

```ts
import { task, logger } from "@trigger.dev/sdk";
import { Resend } from "resend";
import { InviteEmail } from "../apps/web/src/emails/invite";

type InviteEmailPayload = {
  inviterName: string;
  recipientEmail: string;
  token: string;
  expiresAt: string;
};

export const sendInviteEmailTask = task({
  id: "send-invite-email",
  retry: {
    maxAttempts: 3,
    factor: 2,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
  },
  run: async (payload: InviteEmailPayload) => {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const from = process.env.EMAIL_FROM ?? "App Template <hello@your-domain.com>";
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const inviteUrl = `${appUrl}/invite/${payload.token}`;

    logger.info("Sending invite email", {
      to: payload.recipientEmail,
      inviter: payload.inviterName,
    });

    const { data, error } = await resend.emails.send({
      from,
      to: payload.recipientEmail,
      subject: `${payload.inviterName} invited you to join`,
      react: InviteEmail({
        inviterName: payload.inviterName,
        inviteUrl,
        expiresAt: payload.expiresAt,
      }),
    });

    if (error) {
      logger.error("Invite email send failed", { error });
      throw new Error(`Invite email send failed: ${error.message}`);
    }

    logger.info("Invite email sent", { emailId: data?.id });
    return { emailId: data?.id };
  },
});
```

**Step 3: Verify Trigger.dev picks up the task**

Run: `npm run dev:trigger` — check that `send-invite-email` is registered.

**Step 4: Commit**

```bash
git add apps/web/src/emails/invite.tsx trigger/send-invite-email.ts
git commit -m "feat(trigger): add send-invite-email task and invite email template"
```

---

### Task 6: Trigger.dev — Expire Stale Invites Cron

**Files:**
- Create: `trigger/expire-stale-invites.ts`

**Step 1: Create the cron task**

Create `trigger/expire-stale-invites.ts`:

```ts
import { schedules, logger } from "@trigger.dev/sdk";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export const expireStaleInvitesTask = schedules.task({
  id: "expire-stale-invites",
  cron: "0 3 * * *", // Daily at 3 AM UTC
  run: async () => {
    const { data, error } = await supabase
      .from("invites")
      .update({ status: "expired" })
      .eq("status", "pending")
      .lt("expires_at", new Date().toISOString())
      .select("id");

    if (error) {
      logger.error("Failed to expire stale invites", { error });
      throw new Error(`Failed to expire invites: ${error.message}`);
    }

    const count = data?.length ?? 0;
    logger.info("Expired stale invites", { count });
    return { expired: count };
  },
});
```

**Step 2: Commit**

```bash
git add trigger/expire-stale-invites.ts
git commit -m "feat(trigger): add daily cron to expire stale invites"
```

---

### Task 7: Web — Invite Server Actions

**Files:**
- Create: `apps/web/src/features/invites/actions.ts`
- Create: `apps/web/src/features/invites/queries.ts`

**Step 1: Create queries**

Create `apps/web/src/features/invites/queries.ts`:

```ts
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/roles";

export async function getUserInvites() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { invites: [], stats: null };

  const [invitesResult, statsResult] = await Promise.all([
    supabase
      .from("invites")
      .select("*")
      .eq("invited_by", user.id)
      .order("created_at", { ascending: false }),
    supabase.rpc("get_invite_stats"),
  ]);

  return {
    invites: invitesResult.data ?? [],
    stats: statsResult.data,
  };
}

export async function getAdminInvites(params: {
  q?: string;
  status?: string;
  page?: string;
}) {
  await requireAdmin();
  const supabase = await createClient();

  const page = Math.max(1, parseInt(params.page || "1", 10));

  const { data, error } = await supabase.rpc("admin_get_invites", {
    search_query: params.q || null,
    status_filter: params.status || null,
    page_number: page,
    page_size: 20,
  });

  if (error) {
    console.error("Failed to fetch admin invites:", error.message);
    return { invites: [], totalCount: 0, page };
  }

  const invites = data ?? [];
  const totalCount = invites.length > 0 ? Number(invites[0].total_count) : 0;

  return { invites, totalCount, page };
}
```

**Step 2: Create actions**

Create `apps/web/src/features/invites/actions.ts`:

```ts
"use server";

import { revalidatePath } from "next/cache";
import { tasks } from "@trigger.dev/sdk";
import { createClient } from "@/lib/supabase/server";

export async function sendInvite(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const email = formData.get("email") as string;
  const role = (formData.get("role") as string) || "user";

  if (!email || !email.includes("@")) {
    return { error: "Please enter a valid email address" };
  }

  const { data, error } = await supabase.rpc("create_invite", {
    p_email: email.toLowerCase(),
    p_role: role,
  });

  if (error) {
    return { error: error.message };
  }

  const result = data as { error?: string; id?: string; token?: string; email?: string; expires_at?: string };

  if (result.error) {
    return { error: result.error };
  }

  // Get inviter name for the email
  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", user.id)
    .single();

  const inviterName = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") || "Someone";

  // Trigger invite email
  try {
    await tasks.trigger("send-invite-email", {
      inviterName,
      recipientEmail: result.email!,
      token: result.token!,
      expiresAt: result.expires_at!,
    });
  } catch (triggerError) {
    console.error("Failed to trigger invite email:", triggerError);
    // Don't fail the invite creation if email trigger fails
  }

  revalidatePath("/settings/invites");
  revalidatePath("/admin/invites");
  return { success: true };
}

export async function revokeInvite(inviteId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { error } = await supabase
    .from("invites")
    .update({ status: "revoked" })
    .eq("id", inviteId)
    .eq("status", "pending");

  if (error) {
    return { error: "Failed to revoke invite" };
  }

  // Log activity
  const { rpc } = supabase;
  await supabase.rpc("log_activity", {
    p_user_id: user.id,
    p_actor_id: user.id,
    p_category: "invite",
    p_action: "revoked",
    p_description: `Revoked invite ${inviteId}`,
    p_target_type: "invite",
    p_metadata: { invite_id: inviteId },
    p_ip_address: null,
  });

  revalidatePath("/settings/invites");
  revalidatePath("/admin/invites");
  return { success: true };
}
```

**Step 3: Commit**

```bash
git add apps/web/src/features/invites/
git commit -m "feat(web): add invite server actions and queries"
```

---

### Task 8: Web — Invite Landing Page (`/invite/[token]`)

**Files:**
- Create: `apps/web/src/app/(auth)/invite/[token]/page.tsx`

**Step 1: Create the invite landing page**

Create `apps/web/src/app/(auth)/invite/[token]/page.tsx`:

```tsx
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { APP_NAME } from "@/lib/config";
import Link from "next/link";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const supabase = await createClient();

  // Check if user is already logged in
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    redirect("/dashboard");
  }

  // Validate the token
  const { data, error } = await supabase.rpc("validate_invite_token", {
    p_token: token,
  });

  const result = data as { valid: boolean; email?: string; inviter_name?: string } | null;

  if (error || !result?.valid) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">Invite not found</CardTitle>
            <CardDescription>
              This invite link has expired or is no longer valid.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button asChild>
              <Link href="/auth">Go to sign up</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">You&apos;re invited!</CardTitle>
          <CardDescription>
            <strong>{result.inviter_name}</strong> invited you to join{" "}
            <strong>{APP_NAME}</strong>
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button asChild>
            <Link href={`/auth?mode=signup&invite=${token}&email=${encodeURIComponent(result.email ?? "")}`}>
              Accept invite
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/app/(auth)/invite/
git commit -m "feat(web): add invite landing page with token validation"
```

---

### Task 9: Web — Sign-up Integration

**Files:**
- Modify: `apps/web/src/features/auth/components/auth-panel.tsx`
- Modify: `apps/web/src/features/auth/actions.ts`

**Step 1: Update sign-up form to handle invite params**

In `apps/web/src/features/auth/components/auth-panel.tsx`, update the `SignUpForm` to accept `inviteEmail` and `inviteToken` props. When present:
- Pre-fill the email field and make it read-only
- Show an "Invited by..." badge above the form
- Include a hidden `invite_token` field in the form

**Step 2: Update the auth page to pass invite params**

In `apps/web/src/app/(auth)/auth/page.tsx`, read `invite` and `email` from `searchParams` and pass them to `AuthPanel`.

**Step 3: No server action changes needed**

The invite acceptance is handled by the database trigger on `profiles` INSERT (Task 3). The sign-up flow remains the same — the trigger matches by email automatically.

**Step 4: Commit**

```bash
git add apps/web/src/features/auth/components/auth-panel.tsx apps/web/src/app/(auth)/auth/page.tsx
git commit -m "feat(web): integrate invite token into sign-up flow"
```

---

### Task 10: Web — User Settings Invites Page

**Files:**
- Create: `apps/web/src/app/(dashboard)/settings/invites/page.tsx`
- Create: `apps/web/src/features/invites/components/invite-form.tsx`
- Create: `apps/web/src/features/invites/components/invite-table.tsx`
- Modify: `apps/web/src/features/settings/components/settings-nav.tsx`

**Step 1: Create the invite form component**

Create `apps/web/src/features/invites/components/invite-form.tsx` — a client component with:
- Email input + Send button
- Uses `useActionState` with the `sendInvite` action
- Shows success/error toast via sonner
- Displays remaining invite count from stats

**Step 2: Create the invite table component**

Create `apps/web/src/features/invites/components/invite-table.tsx` — a client component with:
- Table columns: Email, Status (badge), Sent, Actions
- Status badges: pending (yellow), accepted (green), expired (gray), revoked (red)
- Revoke button for pending invites (calls `revokeInvite` action)
- Referral stats summary below the table

**Step 3: Create the settings page**

Create `apps/web/src/app/(dashboard)/settings/invites/page.tsx`:

```tsx
import { getUserInvites } from "@/features/invites/queries";
import { InviteForm } from "@/features/invites/components/invite-form";
import { InviteTable } from "@/features/invites/components/invite-table";

export default async function SettingsInvitesPage() {
  const { invites, stats } = await getUserInvites();

  return (
    <div className="space-y-6">
      <InviteForm stats={stats} />
      <InviteTable invites={invites} stats={stats} />
    </div>
  );
}
```

**Step 4: Add "Invites" to settings nav**

In `apps/web/src/features/settings/components/settings-nav.tsx`, add to `navItems`:

```ts
{ title: "Invites", href: "/settings/invites", icon: UserPlus },
```

Import `UserPlus` from `lucide-react`.

**Step 5: Commit**

```bash
git add apps/web/src/app/(dashboard)/settings/invites/ apps/web/src/features/invites/components/ apps/web/src/features/settings/components/settings-nav.tsx
git commit -m "feat(web): add user invite settings page with form and table"
```

---

### Task 11: Web — Admin Invites Page

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/invites/page.tsx`
- Create: `apps/web/src/features/invites/components/admin-invite-table.tsx`
- Create: `apps/web/src/features/invites/components/invite-settings-form.tsx`
- Modify: `apps/web/src/lib/nav.ts`

**Step 1: Create admin invite table component**

Create `apps/web/src/features/invites/components/admin-invite-table.tsx` — shows all invites across the platform. Columns: Email, Invited By, Role, Status, Sent, Accepted By, Actions. Searchable by email. Filterable by status.

**Step 2: Create invite settings form**

Create `apps/web/src/features/invites/components/invite-settings-form.tsx` — admin controls:
- Toggle: Enable/disable user invites
- Number input: Invite expiry days
- Number input: Invite limit count
- Number input: Invite limit period days
- Uses `updateAppSettings` action from existing admin actions

**Step 3: Create admin invites page**

Create `apps/web/src/app/(dashboard)/admin/invites/page.tsx`:

```tsx
import { getAdminInvites } from "@/features/invites/queries";
import { getAppSettings } from "@/features/admin/queries";
import { InviteForm } from "@/features/invites/components/invite-form";
import { AdminInviteTable } from "@/features/invites/components/admin-invite-table";
import { InviteSettingsForm } from "@/features/invites/components/invite-settings-form";

export default async function AdminInvitesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const params = await searchParams;
  const [{ invites, totalCount, page }, settings, statsResult] = await Promise.all([
    getAdminInvites(params),
    getAppSettings(["invites_enabled", "invite_expiry_days", "invite_limit_count", "invite_limit_period_days"]),
    // Admin also gets their own stats for the form
    (async () => {
      const { createClient } = await import("@/lib/supabase/server");
      const supabase = await createClient();
      return supabase.rpc("get_invite_stats");
    })(),
  ]);

  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">Invites</h1>
        <p className="text-muted-foreground">Manage invitations and referral settings.</p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <InviteForm stats={statsResult.data} isAdmin />
          <AdminInviteTable invites={invites} totalCount={totalCount} page={page} />
        </div>
        <aside>
          <InviteSettingsForm settings={settings} />
        </aside>
      </div>
    </div>
  );
}
```

**Step 4: Add to admin nav**

In `apps/web/src/lib/nav.ts`, add to `adminNavItems`:

```ts
{ title: "Invites", href: "/admin/invites", icon: UserPlus },
```

Import `UserPlus` from `lucide-react`. Also add to `pageRoutes`:

```ts
"/admin/invites": {
  title: "Invites",
  description: "Manage invitations and referral settings",
},
```

**Step 5: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/invites/ apps/web/src/features/invites/components/ apps/web/src/lib/nav.ts
git commit -m "feat(web): add admin invites page with settings and referral overview"
```

---

### Task 12: Mobile — Invites Screen

**Files:**
- Create: `apps/mobile/app/(app)/(tabs)/you/invites.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/you/index.tsx`

**Step 1: Create the invites screen**

Create `apps/mobile/app/(app)/(tabs)/you/invites.tsx` following the mobile settings screen pattern:

- `ScreenHeader` with "Invites" title
- Invite form at top: email `Input` + `Button`
- Rate limit display: "X of Y invites remaining"
- `FlatList` of sent invites with status badges
- Swipe or long-press to revoke pending invites
- Referral stats: "N people joined from your invites"
- Uses direct Supabase calls (same pattern as other mobile screens)
- Calls `create_invite` RPC for sending
- Calls `get_invite_stats` RPC for stats
- Fetches invites from `invites` table with `.eq("invited_by", user.id)`

**Step 2: Add invites row to You screen**

In `apps/mobile/app/(app)/(tabs)/you/index.tsx`, add a `SettingsRow` in the Account section:

```tsx
<SettingsRow
  icon="send"
  label="Invites"
  onPress={() => router.push("/(app)/(tabs)/you/invites")}
/>
```

Add it after the Email row with a border separator.

**Step 3: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/invites.tsx apps/mobile/app/(app)/(tabs)/you/index.tsx
git commit -m "feat(mobile): add invites screen with form, list, and stats"
```

---

### Task 13: Mobile — Sign-up Integration

**Files:**
- Modify: `apps/mobile/app/(auth)/sign-up.tsx`

**Step 1: Handle invite deep link params**

Update `apps/mobile/app/(auth)/sign-up.tsx` to:
- Read `invite` and `email` from Expo Router `useLocalSearchParams()`
- When present: pre-fill email and make it read-only, show "Invited by..." badge
- The acceptance is handled by the same database trigger (matches by email on profile creation)

**Step 2: Commit**

```bash
git add apps/mobile/app/(auth)/sign-up.tsx
git commit -m "feat(mobile): integrate invite params into sign-up screen"
```

---

### Task 14: Web Proxy — Invite Route Exception

**Files:**
- Modify: `apps/web/src/lib/supabase/proxy.ts`

**Step 1: Add invite route to public paths**

In `apps/web/src/lib/supabase/proxy.ts`, update the authenticated-user redirect logic to also exclude `/invite` paths (so authenticated users clicking an invite link don't get redirected to dashboard before seeing the invite page):

Add `!request.nextUrl.pathname.startsWith("/invite")` to the condition that redirects authenticated users away from auth pages. Actually, the invite page already handles this by redirecting logged-in users to `/dashboard` — so this is about ensuring unauthenticated users can access `/invite/[token]` which they already can since it's under the `(auth)` route group.

Verify the proxy doesn't block `/invite/` paths — it should be fine since the redirect only targets `/auth` and `/forgot-password` prefixes.

**Step 2: Commit (if changes needed)**

```bash
git add apps/web/src/lib/supabase/proxy.ts
git commit -m "fix(web): ensure invite routes are accessible"
```

---

### Task 15: Documentation

**Files:**
- Modify: `CLAUDE.md` (root)
- Create: `apps/web/src/features/invites/CLAUDE.md`
- Modify: `apps/web/CLAUDE.md`
- Modify: `apps/mobile/CLAUDE.md`
- Modify: `packages/shared/CLAUDE.md`

**Step 1: Create feature CLAUDE.md**

Create `apps/web/src/features/invites/CLAUDE.md`:

```markdown
# Invites Feature

## Overview

Cross-platform invite system with magic links, referral tracking, rate limiting, and admin controls.

## Architecture

- **Database:** `invites` table with RLS. `create_invite()` RPC handles all validation and rate limiting server-side.
- **Email:** Trigger.dev `send-invite-email` task → Resend → React Email template
- **Acceptance:** Database trigger on `profiles` INSERT matches by email, updates invite status, notifies inviter
- **Expiry:** Trigger.dev cron `expire-stale-invites` runs daily

## Key Files

- `actions.ts` — `sendInvite()`, `revokeInvite()` server actions
- `queries.ts` — `getUserInvites()`, `getAdminInvites()`
- `components/invite-form.tsx` — Email input + send button + rate limit display
- `components/invite-table.tsx` — User's sent invites table
- `components/admin-invite-table.tsx` — All invites (admin view)
- `components/invite-settings-form.tsx` — Admin invite config

## Rate Limiting

Controlled by `app_settings`:
- `invites_enabled` — global toggle (admins bypass)
- `invite_limit_count` — max invites per period
- `invite_limit_period_days` — rate limit window
- `invite_expiry_days` — days until invite expires

**Revoked invites still count toward the rate limit.** This prevents send-revoke-repeat abuse.

## Creating an Invite Programmatically

```ts
import { sendInvite } from "@/features/invites/actions";
const formData = new FormData();
formData.set("email", "user@example.com");
formData.set("role", "user"); // or "admin" (admin only)
await sendInvite(formData);
```
```

**Step 2: Update root CLAUDE.md**

Add an "Invites" section to the root `CLAUDE.md` after the Notifications section.

**Step 3: Update web and mobile CLAUDE.md files**

Add invite references to both app CLAUDE.md files.

**Step 4: Commit**

```bash
git add CLAUDE.md apps/web/src/features/invites/CLAUDE.md apps/web/CLAUDE.md apps/mobile/CLAUDE.md packages/shared/CLAUDE.md
git commit -m "docs: add invite system documentation to CLAUDE.md files"
```

---

### Task 16: Verify End-to-End

**Step 1: Start the dev environment**

Run: `npm run dev:all`

**Step 2: Test user invite flow (web)**

1. Log in as a regular user
2. Go to Settings → Invites
3. Send an invite to a test email
4. Verify invite appears in table with "pending" status
5. Check Trigger.dev dashboard for `send-invite-email` task

**Step 3: Test invite landing page**

1. Copy the invite token from the database
2. Visit `/invite/<token>` while logged out
3. Verify the invite page shows inviter name and accept button
4. Click accept → verify redirect to sign-up with email pre-filled

**Step 4: Test admin flows**

1. Log in as admin
2. Go to Admin → Invites
3. Verify all invites are visible
4. Test invite settings (toggle, change limits)
5. Send an admin invite with role selector

**Step 5: Test mobile**

1. Open mobile app
2. Go to You → Invites
3. Send an invite
4. Verify list and stats display correctly

**Step 6: Test acceptance trigger**

1. Complete sign-up with an invited email
2. Verify invite status changes to "accepted"
3. Verify inviter receives a notification

Plan complete and saved to `docs/plans/2026-02-26-invite-system-implementation.md`. Two execution options:

**1. Subagent-Driven (this session)** — I dispatch a fresh subagent per task, review between tasks, fast iteration

**2. Parallel Session (separate)** — Open a new session with executing-plans, batch execution with checkpoints

Which approach?