# Waitlist System Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** When `allow_signups` is disabled, convert the signup page into a waitlist form. Admins manage the waitlist and approve entries, which sends an email with a pre-filled signup link.

**Architecture:** Standalone `waitlist` table with RLS. Signup pages check `allow_signups` setting and swap between normal signup and waitlist form. Admin `/admin/waitlist` page with 40/60 split layout. Approval generates a token and triggers a Resend email via Trigger.dev.

**Tech Stack:** Supabase (Postgres + RLS), Next.js server actions, React Email + Resend, Trigger.dev, ShadCN UI, Expo/React Native

---

### Task 1: Database Migration — Waitlist Table + RLS

**Files:**
- Create: `supabase/migrations/<timestamp>_create_waitlist_table.sql`

**Step 1: Write the migration**

```sql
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

-- Anon users can check if their email is already on the waitlist
-- (needed for the signup page to show "already on waitlist" message)
create policy "Anyone can check their own waitlist status"
  on public.waitlist for select
  using (true);
```

**Step 2: Apply the migration**

Run: `npx supabase migration new create_waitlist_table`
Then paste the SQL into the generated file.
Run: `npx supabase db push --local`

**Step 3: Commit**

```bash
git add supabase/migrations/*_create_waitlist_table.sql
git commit -m "feat: add waitlist table with RLS policies"
```

---

### Task 2: Database Migration — Add allow_signups to Feature Flags Policy

**Files:**
- Create: `supabase/migrations/<timestamp>_add_allow_signups_to_feature_flags.sql`

**Step 1: Write the migration**

```sql
-- Add allow_signups to the list of feature flags readable by authenticated users
-- so signup pages can check whether signups are enabled
drop policy if exists "Authenticated users can read feature flags" on public.app_settings;

create policy "Authenticated users can read feature flags"
  on public.app_settings for select
  using (
    key in ('feedback_enabled', 'invites_enabled', 'mfa_enabled', 'enable_onboarding', 'allow_signups')
    and auth.role() = 'authenticated'
  );

-- Also allow anon users to read allow_signups specifically
-- (needed for the signup page which is unauthenticated)
create policy "Anyone can read signup setting"
  on public.app_settings for select
  using (
    key = 'allow_signups'
  );
```

**Step 2: Apply the migration**

Run: `npx supabase migration new add_allow_signups_to_feature_flags`
Then paste the SQL.
Run: `npx supabase db push --local`

**Step 3: Commit**

```bash
git add supabase/migrations/*_add_allow_signups_to_feature_flags.sql
git commit -m "feat: allow anon users to read allow_signups setting"
```

---

### Task 3: Shared Types

**Files:**
- Modify: `packages/shared/src/types/index.ts`

**Step 1: Add waitlist types**

Add to the end of the file, following the existing pattern:

```typescript
// Waitlist
export type WaitlistStatus = "pending" | "approved" | "rejected";

export type WaitlistEntry = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  status: WaitlistStatus;
  token: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
};
```

**Step 2: Commit**

```bash
git add packages/shared/src/types/index.ts
git commit -m "feat: add WaitlistEntry and WaitlistStatus shared types"
```

---

### Task 4: Web — Waitlist Server Actions

**Files:**
- Create: `apps/web/src/features/waitlist/actions.ts`

**Step 1: Create the actions file**

Read `apps/web/src/features/auth/actions.ts` and `apps/web/src/features/invites/actions.ts` for patterns.

```typescript
"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { revalidatePath } from "next/cache";
import { tasks } from "@trigger.dev/sdk";

export async function joinWaitlist(formData: FormData) {
  const email = (formData.get("email") as string)?.trim().toLowerCase();
  const firstName = (formData.get("first_name") as string)?.trim();
  const lastName = (formData.get("last_name") as string)?.trim();

  if (!email || !firstName || !lastName) {
    return { error: "All fields are required." };
  }

  // Use service client to bypass RLS for the insert
  // (anon policy allows insert, but we use service client for reliability)
  const supabase = createServiceClient();

  // Check for duplicate
  const { data: existing } = await supabase
    .from("waitlist")
    .select("id, status")
    .ilike("email", email)
    .maybeSingle();

  if (existing) {
    if (existing.status === "approved") {
      return { error: "You've already been approved! Check your email for the signup link." };
    }
    if (existing.status === "pending") {
      return { error: "You're already on the waitlist. We'll notify you when a spot opens up!" };
    }
    // If rejected, allow re-joining
  }

  const { error } = await supabase.from("waitlist").upsert(
    {
      email,
      first_name: firstName,
      last_name: lastName,
      status: "pending",
      token: null,
      approved_by: null,
      approved_at: null,
    },
    { onConflict: "email" }
  );

  if (error) {
    console.error("Failed to join waitlist:", error.message);
    return { error: "Something went wrong. Please try again." };
  }

  return { success: true };
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/waitlist/actions.ts
git commit -m "feat: add joinWaitlist server action"
```

---

### Task 5: Web — Admin Waitlist Actions

**Files:**
- Create: `apps/web/src/features/waitlist/admin-actions.ts`

**Step 1: Create admin actions**

Read `apps/web/src/features/feedback/admin-actions.ts` for the exact pattern (requireAdmin, logActivity, etc).

```typescript
"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { revalidatePath } from "next/cache";
import { tasks } from "@trigger.dev/sdk";
import { requireAdmin } from "@/lib/auth";
import { logActivity } from "@/lib/activity-log";
import type { WaitlistEntry } from "@procraft/shared";

export async function getWaitlistEntries(filters?: {
  status?: string;
  q?: string;
  page?: string;
}) {
  await requireAdmin();
  const supabase = await createClient();

  const page = Math.max(1, parseInt(filters?.page || "1", 10));
  const pageSize = 20;
  const offset = (page - 1) * pageSize;

  let query = supabase
    .from("waitlist")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (filters?.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  if (filters?.q) {
    query = query.or(
      `email.ilike.%${filters.q}%,first_name.ilike.%${filters.q}%,last_name.ilike.%${filters.q}%`
    );
  }

  const { data, count, error } = await query;

  if (error) {
    console.error("Failed to fetch waitlist:", error.message);
    return { entries: [] as WaitlistEntry[], totalCount: 0, page };
  }

  return {
    entries: (data ?? []) as WaitlistEntry[],
    totalCount: count ?? 0,
    page,
  };
}

export async function approveWaitlistEntry(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Not authenticated" };

  // Generate a unique token
  const token = crypto.randomUUID();

  const { data: entry, error } = await supabase
    .from("waitlist")
    .update({
      status: "approved",
      token,
      approved_by: user.id,
      approved_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("status", "pending")
    .select()
    .single();

  if (error || !entry) {
    console.error("Failed to approve waitlist entry:", error?.message);
    return { error: "Failed to approve. Entry may already be processed." };
  }

  // Log activity
  await logActivity(supabase, {
    actorId: user.id,
    category: "admin",
    action: "waitlist_approved",
    description: `Approved waitlist entry for ${entry.email}`,
    targetType: "waitlist",
    metadata: { waitlist_id: id, email: entry.email },
  });

  // Trigger approval email
  try {
    await tasks.trigger("send-waitlist-approval-email", {
      recipientEmail: entry.email,
      firstName: entry.first_name,
      token: entry.token,
    });
  } catch (triggerError) {
    console.error("Failed to trigger approval email:", triggerError);
    // Don't fail the approval — email can be resent
  }

  revalidatePath("/admin/waitlist");
  return { success: true };
}

export async function rejectWaitlistEntry(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Not authenticated" };

  const { data: entry, error } = await supabase
    .from("waitlist")
    .update({ status: "rejected" })
    .eq("id", id)
    .eq("status", "pending")
    .select()
    .single();

  if (error || !entry) {
    console.error("Failed to reject waitlist entry:", error?.message);
    return { error: "Failed to reject. Entry may already be processed." };
  }

  await logActivity(supabase, {
    actorId: user.id,
    category: "admin",
    action: "waitlist_rejected",
    description: `Rejected waitlist entry for ${entry.email}`,
    targetType: "waitlist",
    metadata: { waitlist_id: id, email: entry.email },
  });

  revalidatePath("/admin/waitlist");
  return { success: true };
}

export async function bulkApproveWaitlist(ids: string[]) {
  await requireAdmin();
  const results = await Promise.allSettled(
    ids.map((id) => approveWaitlistEntry(id))
  );

  const succeeded = results.filter(
    (r) => r.status === "fulfilled" && "success" in (r.value ?? {})
  ).length;
  const failed = results.length - succeeded;

  revalidatePath("/admin/waitlist");
  return { succeeded, failed };
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/waitlist/admin-actions.ts
git commit -m "feat: add admin waitlist actions (approve, reject, bulk)"
```

---

### Task 6: Email Template + Trigger.dev Task

**Files:**
- Create: `apps/web/src/emails/waitlist-approval.tsx`
- Create: `trigger/send-waitlist-approval-email.ts`

**Step 1: Create the email template**

Read `apps/web/src/emails/invite.tsx` for the exact pattern (styles, EmailLayout, etc).

```typescript
import { Heading, Text, Button, Section } from "@react-email/components";
import { EmailLayout } from "./components/layout";
import { APP_NAME } from "@procraft/shared";

type WaitlistApprovalEmailProps = {
  firstName: string;
  signupUrl: string;
};

export function WaitlistApprovalEmail({
  firstName,
  signupUrl,
}: WaitlistApprovalEmailProps) {
  return (
    <EmailLayout preview={`You've been approved to join ${APP_NAME}!`}>
      <Heading as="h1" style={heading}>
        You&apos;re in!
      </Heading>
      <Text style={paragraph}>
        Great news, <strong>{firstName}</strong>! You&apos;ve been approved to
        join <strong>{APP_NAME}</strong>. Click below to create your account.
      </Text>
      <Section style={buttonContainer}>
        <Button style={button} href={signupUrl}>
          Create Your Account
        </Button>
      </Section>
      <Text style={footnote}>
        Your details have been pre-filled to make signup quick and easy. If you
        didn&apos;t request this, you can safely ignore this email.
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

Read `trigger/send-invite-email.ts` for the exact pattern.

```typescript
import { task, logger } from "@trigger.dev/sdk";
import { Resend } from "resend";
import { WaitlistApprovalEmail } from "../apps/web/src/emails/waitlist-approval";

type WaitlistApprovalEmailPayload = {
  recipientEmail: string;
  firstName: string;
  token: string;
};

export const sendWaitlistApprovalEmailTask = task({
  id: "send-waitlist-approval-email",
  retry: {
    maxAttempts: 3,
    factor: 2,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
  },
  run: async (payload: WaitlistApprovalEmailPayload) => {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const from =
      process.env.EMAIL_FROM ?? "App Template <hello@your-domain.com>";
    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

    const signupUrl = `${appUrl}/auth?mode=signup&waitlist_token=${payload.token}`;

    logger.info("Sending waitlist approval email", {
      to: payload.recipientEmail,
    });

    const { data, error } = await resend.emails.send({
      from,
      to: payload.recipientEmail,
      subject: `You're approved to join ${process.env.APP_NAME || "us"}!`,
      react: WaitlistApprovalEmail({
        firstName: payload.firstName,
        signupUrl,
      }),
    });

    if (error) {
      logger.error("Waitlist approval email send failed", { error });
      throw new Error(
        `Waitlist approval email send failed: ${error.message}`
      );
    }

    logger.info("Waitlist approval email sent", { emailId: data?.id });
    return { emailId: data?.id };
  },
});
```

**Step 3: Commit**

```bash
git add apps/web/src/emails/waitlist-approval.tsx trigger/send-waitlist-approval-email.ts
git commit -m "feat: add waitlist approval email template and Trigger.dev task"
```

---

### Task 7: Web — Modify Signup Page for Waitlist

**Files:**
- Modify: `apps/web/src/app/(auth)/auth/page.tsx`
- Modify: `apps/web/src/features/auth/components/auth-panel.tsx`
- Create: `apps/web/src/features/waitlist/components/waitlist-form.tsx`

**Step 1: Create the waitlist form component**

Read `apps/web/src/features/auth/components/auth-panel.tsx` for form patterns (Input, Button, Label styling).
Read the CLAUDE.md files in `apps/web/src/app/` and `apps/web/src/components/` for UI standards.

Create a `WaitlistForm` component that:
- Shows first name, last name, and email inputs
- Submits via `joinWaitlist` server action
- Shows success message ("You're on the list!") or error
- Matches the visual style of the existing auth forms

```typescript
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { joinWaitlist } from "@/features/waitlist/actions";
import { APP_NAME } from "@/lib/config";
import { CheckCircle2, Loader2 } from "lucide-react";

export function WaitlistForm() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const result = await joinWaitlist(formData);

    setIsLoading(false);
    if (result.error) {
      setError(result.error);
    } else {
      setSuccess(true);
    }
  }

  if (success) {
    return (
      <div className="flex flex-col items-center gap-4 py-8 text-center">
        <CheckCircle2 className="h-12 w-12 text-primary" />
        <h2 className="text-2xl font-bold">You&apos;re on the list!</h2>
        <p className="text-muted-foreground max-w-sm">
          We&apos;ll send you an email when your spot is ready. Thanks for your
          interest in {APP_NAME}!
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="text-center space-y-2 mb-6">
        <h2 className="text-2xl font-bold">Join the Waitlist</h2>
        <p className="text-sm text-muted-foreground">
          {APP_NAME} is currently invite-only. Join the waitlist and we&apos;ll
          let you know when a spot opens up.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="waitlist-first-name">First name</Label>
          <Input
            id="waitlist-first-name"
            name="first_name"
            placeholder="Jane"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="waitlist-last-name">Last name</Label>
          <Input
            id="waitlist-last-name"
            name="last_name"
            placeholder="Doe"
            required
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="waitlist-email">Email</Label>
        <Input
          id="waitlist-email"
          name="email"
          type="email"
          placeholder="you@example.com"
          required
        />
      </div>

      {error && (
        <p className="text-sm text-destructive text-center">{error}</p>
      )}

      <Button type="submit" className="w-full" disabled={isLoading}>
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Join Waitlist
      </Button>
    </form>
  );
}
```

**Step 2: Modify the auth page to check allow_signups**

Update `apps/web/src/app/(auth)/auth/page.tsx` to:
1. Fetch the `allow_signups` setting server-side
2. Check for `waitlist_token` in searchParams
3. Pass `signupsEnabled` and `waitlistToken` to `AuthPanel`

```typescript
import { AuthPanel } from "@/features/auth/components/auth-panel";
import { createClient } from "@/lib/supabase/server";

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{
    message?: string;
    mode?: string;
    invite?: string;
    email?: string;
    waitlist_token?: string;
  }>;
}) {
  const { message, mode, invite, email, waitlist_token } = await searchParams;

  // Check if signups are enabled
  const supabase = await createClient();
  const { data: setting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "allow_signups")
    .single();

  const signupsEnabled = setting?.value === true;

  // If a waitlist token is provided, validate it and get entry data
  let waitlistEntry: { email: string; first_name: string; last_name: string } | null = null;
  if (waitlist_token) {
    const { data } = await supabase
      .from("waitlist")
      .select("email, first_name, last_name")
      .eq("token", waitlist_token)
      .eq("status", "approved")
      .single();
    waitlistEntry = data;
  }

  return (
    <AuthPanel
      message={message}
      mode={mode}
      inviteToken={invite}
      inviteEmail={email}
      signupsEnabled={signupsEnabled}
      waitlistToken={waitlist_token}
      waitlistEntry={waitlistEntry}
    />
  );
}
```

**Step 3: Modify AuthPanel to show waitlist form when signups disabled**

Update `apps/web/src/features/auth/components/auth-panel.tsx`:
- Add `signupsEnabled`, `waitlistToken`, and `waitlistEntry` props
- When `signupsEnabled` is false AND no `waitlistToken` or `inviteToken`: show `WaitlistForm` instead of sign-up form
- When `waitlistToken` is present with valid entry: show normal sign-up form with pre-filled data
- Sign-in form always remains accessible

The key change is in the sign-up side of the panel. Where the `SignUpForm` currently renders, wrap it:

```tsx
{!signupsEnabled && !inviteToken && !waitlistToken ? (
  <WaitlistForm />
) : (
  <SignUpForm
    inviteToken={inviteToken ?? waitlistToken}
    inviteEmail={waitlistEntry?.email ?? inviteEmail}
    defaultFirstName={waitlistEntry?.first_name}
    defaultLastName={waitlistEntry?.last_name}
  />
)}
```

Also add `defaultFirstName` and `defaultLastName` props to the `SignUpForm`, and set `defaultValue` on the name inputs when these are provided.

**Step 4: Commit**

```bash
git add apps/web/src/features/waitlist/components/waitlist-form.tsx apps/web/src/app/(auth)/auth/page.tsx apps/web/src/features/auth/components/auth-panel.tsx
git commit -m "feat: show waitlist form when signups disabled on web"
```

---

### Task 8: Web — Enforce allow_signups in Server Action

**Files:**
- Modify: `apps/web/src/features/auth/actions.ts`

**Step 1: Add signup check to the signUp action**

In the `signUp` function, before calling `supabase.auth.signUp`, check:
1. Is `allow_signups` enabled? If yes, proceed normally.
2. Is there a valid invite token or waitlist token? If yes, proceed.
3. Otherwise, return an error.

```typescript
export async function signUp(formData: FormData) {
  const supabase = await createClient();

  // Check if signups are allowed
  const { data: setting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "allow_signups")
    .single();

  const signupsEnabled = setting?.value === true;

  if (!signupsEnabled) {
    // Check for waitlist token or invite token that bypasses the restriction
    // (The presence of a valid invite/waitlist is checked at the page level,
    // but this is a server-side guard)
    return { error: "Signups are currently closed." };
  }

  // ... rest of existing signUp logic unchanged
}
```

Note: The existing invite flow works through `supabase.auth.signUp` directly — the invite acceptance happens via DB trigger on profile creation. So we only need to gate the `signUp` action for non-invited, non-waitlisted users. For waitlist-approved users, they'll have a valid token that the page already validated server-side, so we need to also accept a `waitlist_token` form field:

```typescript
export async function signUp(formData: FormData) {
  const supabase = await createClient();
  const waitlistToken = formData.get("waitlist_token") as string | null;
  const inviteToken = formData.get("invite_token") as string | null;

  // Check if signups are allowed (skip check if invite or waitlist token present)
  if (!inviteToken && !waitlistToken) {
    const { data: setting } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "allow_signups")
      .single();

    const signupsEnabled = setting?.value === true;
    if (!signupsEnabled) {
      return { error: "Signups are currently closed." };
    }
  }

  // ... rest of existing signUp logic
}
```

Also add a hidden input for `waitlist_token` in the sign-up form when it's present.

**Step 2: Commit**

```bash
git add apps/web/src/features/auth/actions.ts
git commit -m "feat: enforce allow_signups check in signUp server action"
```

---

### Task 9: Web — Admin Waitlist Page

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/waitlist/page.tsx`
- Create: `apps/web/src/features/waitlist/components/admin-waitlist-table.tsx`
- Create: `apps/web/src/features/waitlist/components/admin-waitlist-detail.tsx`
- Modify: `apps/web/src/lib/nav.ts`

**Step 1: Add navigation entry**

Read `apps/web/src/lib/nav.ts`. Add to `adminNavItems` array (after Invites):

```typescript
{ title: "Waitlist", href: "/admin/waitlist", icon: ClipboardList },
```

Import `ClipboardList` from `lucide-react` at the top.

Add to `pageRoutes`:
```typescript
"/admin/waitlist": {
  title: "Waitlist",
  description: "Manage signup waitlist",
},
```

**Step 2: Create the admin page**

Follow the pattern from `apps/web/src/app/(dashboard)/admin/support/page.tsx` (async server component that fetches data).

```typescript
import { getWaitlistEntries } from "@/features/waitlist/admin-actions";
import { AdminWaitlistTable } from "@/features/waitlist/components/admin-waitlist-table";

export default async function AdminWaitlistPage() {
  const result = await getWaitlistEntries();

  return (
    <AdminWaitlistTable
      initialEntries={result.entries}
      initialTotalCount={result.totalCount}
      initialPage={result.page}
    />
  );
}
```

**Step 3: Create the table component**

Read `apps/web/src/features/feedback/components/admin-ticket-table.tsx` for the exact 40/60 split pattern. Replicate:
- Full-height layout: `h-[calc(100vh-3rem)]`
- Page header (hidden on mobile)
- Status filter pills (Pending / Approved / Rejected / All)
- Search input
- 40/60 split container with table and detail panel
- Mobile drawer fallback
- Pagination

Table columns: Name (first + last), Email, Status (badge), Date Joined
Row click opens detail panel.

Status badges:
- Pending: `bg-yellow-100 text-yellow-800`
- Approved: `bg-green-100 text-green-800`
- Rejected: `bg-red-100 text-red-800`

**Step 4: Create the detail panel component**

Simpler than support tickets — no conversation thread. Shows:
- Entry name and email
- Status badge
- Date joined
- Approve / Reject buttons (when status is pending)
- "Approved by" info (when approved)

**Step 5: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/waitlist/ apps/web/src/features/waitlist/components/ apps/web/src/lib/nav.ts
git commit -m "feat: add admin waitlist page with 40/60 split layout"
```

---

### Task 10: Mobile — Waitlist Form on Sign-Up Screen

**Files:**
- Modify: `apps/mobile/app/(auth)/sign-up.tsx`
- Create: `apps/mobile/components/waitlist-form.tsx`

**Step 1: Create mobile waitlist form component**

Read `apps/mobile/app/(auth)/sign-up.tsx` for the exact input/button patterns used in mobile auth.
Read `apps/mobile/CLAUDE.md` and `apps/mobile/UI_STANDARDS.md` for mobile UI patterns.

The waitlist form should:
- Match the visual style of the existing sign-up screen
- Collect first name, last name, email
- Call `joinWaitlist` via direct Supabase insert (using anon RLS policy) since mobile doesn't have server actions
- Show success state

For mobile, since there are no server actions, the form inserts directly into the waitlist table using the Supabase client (anon RLS policy allows inserts):

```typescript
const { error } = await supabase
  .from("waitlist")
  .insert({
    email: email.toLowerCase(),
    first_name: firstName,
    last_name: lastName,
  });
```

**Step 2: Modify sign-up screen to check allow_signups**

At the top of the sign-up screen, fetch the `allow_signups` setting:

```typescript
const [signupsEnabled, setSignupsEnabled] = useState<boolean | null>(null);

useEffect(() => {
  async function checkSignups() {
    const { data } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "allow_signups")
      .single();
    setSignupsEnabled(data?.value === true);
  }
  checkSignups();
}, []);
```

If `signupsEnabled` is false and no invite token is present, render the `WaitlistForm` component instead of the normal sign-up form.

**Step 3: Commit**

```bash
git add apps/mobile/app/(auth)/sign-up.tsx apps/mobile/components/waitlist-form.tsx
git commit -m "feat: show waitlist form when signups disabled on mobile"
```

---

### Task 11: Mark Waitlist Entry as Used on Signup

**Files:**
- Create: `supabase/migrations/<timestamp>_waitlist_mark_used_on_signup.sql`

**Step 1: Create a trigger that marks waitlist entries when the user signs up**

When a new profile is created (via `handle_new_user`), check if their email matches a waitlist entry and mark it. This can be a simple trigger on `profiles` INSERT:

```sql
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
```

**Step 2: Apply and commit**

Run: `npx supabase migration new waitlist_mark_used_on_signup`
Run: `npx supabase db push --local`

```bash
git add supabase/migrations/*_waitlist_mark_used_on_signup.sql
git commit -m "feat: auto-mark waitlist entry when user signs up"
```

---

### Task 12: Update CLAUDE.md Documentation

**Files:**
- Modify: `CLAUDE.md` (root)

**Step 1: Add Waitlist section to root CLAUDE.md**

Add a `## Waitlist` section after the Two-Factor Authentication section, following the same documentation pattern:

```markdown
## Waitlist

When `allow_signups` is disabled in admin settings, the signup page converts to a waitlist form:

- **Database:** `waitlist` table with email, first_name, last_name, status (pending/approved/rejected), token
- **Signup flow:** Web and mobile check `allow_signups` setting. If disabled, show waitlist form instead of signup form
- **Approval flow:** Admin approves entry → generates token → Trigger.dev sends email with pre-filled signup link
- **Signup link:** `/auth?mode=signup&waitlist_token=TOKEN` — pre-fills name and email, bypasses signup restriction
- **Admin UI:** `/admin/waitlist` — 40/60 split table + panel layout with approve/reject actions
- **Email:** Trigger.dev `send-waitlist-approval-email` task → Resend → React Email
- **Server actions:** `apps/web/src/features/waitlist/actions.ts` (public), `apps/web/src/features/waitlist/admin-actions.ts` (admin)
- **Shared types:** `WaitlistEntry`, `WaitlistStatus` in `@procraft/shared`
```

**Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: add waitlist system documentation to CLAUDE.md"
```
