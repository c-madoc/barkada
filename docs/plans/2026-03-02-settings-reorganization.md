# Settings Page Reorganization — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Simplify settings from 7 pages to 5 by merging password/account/security into one Security page and moving Danger Zone to Profile.

**Architecture:** Extract reusable pieces from `AccountForm` (email card, sessions card, danger zone) into the pages that need them. Reuse `PasswordForm` and `MfaSetupCard` as-is. Delete the password and account pages/routes.

**Tech Stack:** Next.js 16 App Router, React, ShadCN UI, Supabase Auth

---

### Task 1: Update the Security page to include all four sections

**Files:**
- Modify: `apps/web/src/app/(dashboard)/settings/security/page.tsx`

**Step 1: Rewrite the Security page**

The page needs to: fetch user email (for the email card), fetch MFA data, and render four sections. Replace the entire file:

```tsx
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { PasswordForm } from "@/features/settings/components/password-form";
import { EmailCard } from "@/features/settings/components/email-card";
import { MfaSetupCard } from "@/features/mfa/components/mfa-setup-card";
import { SessionsCard } from "@/features/settings/components/sessions-card";
import { getMfaFactors, getRecoveryCodeCount } from "@/features/mfa/actions";

export default async function SettingsSecurityPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth");

  const [factorsResult, countResult] = await Promise.all([
    getMfaFactors(),
    getRecoveryCodeCount(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Security</h2>
        <p className="text-sm text-muted-foreground">
          Manage your password, email, and account security settings.
        </p>
      </div>
      <PasswordForm />
      <EmailCard email={user.email ?? ""} />
      <MfaSetupCard
        initialFactors={factorsResult.factors ?? []}
        initialRecoveryCount={countResult.count ?? 0}
      />
      <SessionsCard />
    </div>
  );
}
```

**Step 2: Verify the page renders**

Run: `npm run dev:web`
Navigate to `/settings/security` — should see all four cards stacked. The PasswordForm and MfaSetupCard will work immediately. EmailCard and SessionsCard don't exist yet (next tasks).

---

### Task 2: Extract EmailCard and SessionsCard components

**Files:**
- Create: `apps/web/src/features/settings/components/email-card.tsx`
- Create: `apps/web/src/features/settings/components/sessions-card.tsx`

**Step 1: Create EmailCard**

Extract the email card from `AccountForm` into its own component:

```tsx
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface EmailCardProps {
  email: string;
}

export function EmailCard({ email }: EmailCardProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <CardTitle className="hidden md:block">Email Address</CardTitle>
          <Badge variant="secondary">Coming soon</Badge>
        </div>
        <CardDescription>
          Change the email address associated with your account.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          <Label>Current email</Label>
          <Input value={email} disabled />
        </div>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Create SessionsCard**

Extract the sessions card from `AccountForm`:

```tsx
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function SessionsCard() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <CardTitle className="hidden md:block">Sessions</CardTitle>
          <Badge variant="secondary">Coming soon</Badge>
        </div>
        <CardDescription>
          View and manage your active sessions across devices.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          Session management will let you see where you&apos;re signed in and
          revoke access from other devices.
        </p>
      </CardContent>
    </Card>
  );
}
```

**Step 3: Verify**

Run: `npm run dev:web`
Navigate to `/settings/security` — all four sections should render: Password, Email, 2FA, Sessions.

---

### Task 3: Add Danger Zone to the Profile page

**Files:**
- Modify: `apps/web/src/app/(dashboard)/settings/page.tsx`
- Create: `apps/web/src/features/settings/components/danger-zone-card.tsx`

**Step 1: Extract DangerZoneCard**

Extract the danger zone from `AccountForm` into its own client component:

```tsx
"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAccount } from "@/features/settings/actions";
import { toast } from "sonner";

const CONFIRMATION_PHRASE = "delete my account";

export function DangerZoneCard() {
  const [confirmText, setConfirmText] = useState("");
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(false);

  const isConfirmed = confirmText.toLowerCase() === CONFIRMATION_PHRASE;

  async function handleDelete() {
    setPending(true);
    const result = await deleteAccount();

    if (result?.error) {
      toast.error(result.error);
      setPending(false);
      setOpen(false);
      setConfirmText("");
    }
  }

  return (
    <Card className="border-destructive/50">
      <CardHeader>
        <CardTitle className="hidden md:block text-destructive">
          Danger Zone
        </CardTitle>
        <CardDescription>
          Permanently delete your account and all associated data. This action
          cannot be undone.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AlertDialog
          open={open}
          onOpenChange={(isOpen) => {
            setOpen(isOpen);
            if (!isOpen) setConfirmText("");
          }}
        >
          <AlertDialogTrigger asChild>
            <Button variant="destructive">Delete Account</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete your account, profile, and all
                associated data. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-2">
              <Label htmlFor="confirm-delete">
                Type{" "}
                <span className="font-semibold">{CONFIRMATION_PHRASE}</span>{" "}
                to confirm
              </Label>
              <Input
                id="confirm-delete"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder={CONFIRMATION_PHRASE}
                autoComplete="off"
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                disabled={!isConfirmed || pending}
                variant="destructive"
              >
                {pending ? "Deleting..." : "Delete my account"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Update the Profile page to include DangerZoneCard**

In `apps/web/src/app/(dashboard)/settings/page.tsx`, wrap `ProfileForm` and `DangerZoneCard` in a container:

```tsx
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ProfileForm } from "@/features/settings/components/profile-form";
import { DangerZoneCard } from "@/features/settings/components/danger-zone-card";

export default async function SettingsProfilePage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name, avatar_url")
    .eq("id", user.id)
    .single();

  return (
    <div className="space-y-6">
      <ProfileForm
        userId={user.id}
        email={user.email ?? ""}
        firstName={profile?.first_name ?? ""}
        lastName={profile?.last_name ?? ""}
        avatarUrl={profile?.avatar_url ?? null}
      />
      <DangerZoneCard />
    </div>
  );
}
```

**Step 3: Verify**

Run: `npm run dev:web`
Navigate to `/settings` — Profile form at top, Danger Zone card at bottom.

---

### Task 4: Update settings navigation

**Files:**
- Modify: `apps/web/src/features/settings/components/settings-nav.tsx`
- Modify: `apps/web/src/app/(dashboard)/settings/layout.tsx`

**Step 1: Remove Password and Account from nav items, remove mfaEnabled filter**

In `settings-nav.tsx`, update the `allNavItems` array to remove Password and Account entries, and remove the Lock and UserCog imports:

Replace the imports line:
```tsx
import { User, Shield, Palette, Bell, UserPlus } from "lucide-react";
```

Replace `allNavItems`:
```tsx
const allNavItems = [
  { title: "Profile", href: "/settings", icon: User },
  { title: "Security", href: "/settings/security", icon: Shield },
  { title: "Appearance", href: "/settings/appearance", icon: Palette },
  { title: "Notifications", href: "/settings/notifications", icon: Bell },
  { title: "Invites", href: "/settings/invites", icon: UserPlus },
];
```

Remove `mfaEnabled` from the `SettingsNavProps` interface and the filter function. The filter only needs to handle `invitesEnabled`:

```tsx
interface SettingsNavProps {
  invitesEnabled?: boolean;
}

export function SettingsNav({ invitesEnabled = true }: SettingsNavProps) {
  const navItems = allNavItems.filter((item) => {
    if (item.href === "/settings/invites" && !invitesEnabled) return false;
    return true;
  });
  // ... rest unchanged
```

**Step 2: Update the settings layout to stop fetching mfa_enabled**

In `layout.tsx`, remove `mfa_enabled` from the query and stop passing it to `SettingsNav`:

```tsx
import { SettingsNav } from "@/features/settings/components/settings-nav";
import { createClient } from "@/lib/supabase/server";

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("app_settings")
    .select("key, value")
    .in("key", ["invites_enabled"]);

  const settings = Object.fromEntries(
    (data ?? []).map((row) => [row.key, row.value])
  );
  const invitesEnabled = settings.invites_enabled ?? true;

  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">
          Manage your account and preferences.
        </p>
      </div>
      <div className="flex flex-col gap-4 md:flex-row md:gap-8">
        <aside className="md:w-48 lg:w-56 shrink-0">
          <SettingsNav invitesEnabled={invitesEnabled} />
        </aside>
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </div>
  );
}
```

**Step 3: Verify**

Run: `npm run dev:web`
Navigate to `/settings` — sidebar should show: Profile, Security, Appearance, Notifications, Invites (if enabled). No Password or Account items.

---

### Task 5: Delete removed pages and clean up old AccountForm

**Files:**
- Delete: `apps/web/src/app/(dashboard)/settings/password/page.tsx`
- Delete: `apps/web/src/app/(dashboard)/settings/account/page.tsx`
- Delete: `apps/web/src/features/settings/components/account-form.tsx`

**Step 1: Delete the files**

```bash
rm apps/web/src/app/\(dashboard\)/settings/password/page.tsx
rm apps/web/src/app/\(dashboard\)/settings/account/page.tsx
rm apps/web/src/features/settings/components/account-form.tsx
```

If the `password/` and `account/` directories are now empty, delete them too:

```bash
rmdir apps/web/src/app/\(dashboard\)/settings/password
rmdir apps/web/src/app/\(dashboard\)/settings/account
```

**Step 2: Check for any remaining imports of AccountForm**

Search for `account-form` or `AccountForm` across the codebase. There should be none remaining after deleting the account page.

**Step 3: Verify**

Run: `npm run dev:web`
- Navigate to `/settings/password` — should 404
- Navigate to `/settings/account` — should 404
- Navigate to `/settings` — profile + danger zone works
- Navigate to `/settings/security` — all four sections work

---

### Task 6: Build verification

**Step 1: Run the build**

```bash
npm run build:web
```

Expected: Build succeeds with no errors. No broken imports, no missing components.

**Step 2: Commit**

```bash
git add -A
git commit -m "refactor: consolidate settings pages — merge password/account into security, add danger zone to profile"
```
