# Email Verification Gate — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Enforce the existing `require_email_verification` admin flag so unverified non-admin users are redirected to a `/verify-email` page instead of accessing the dashboard.

**Architecture:** Add a public-read RLS policy for the flag, check it in the proxy alongside the existing auth check, redirect unverified users to a new `/verify-email` page with a resend button.

**Tech Stack:** Next.js 16 proxy, Supabase Auth (`email_confirmed_at`), Supabase RLS, React 19 `useActionState`

---

### Task 1: Add public-read RLS policy for `require_email_verification`

The proxy runs with the anon key, which can't read `app_settings` (admin-only RLS). Add a targeted policy allowing any authenticated user to read just this one key.

**Files:**
- Create: `supabase/migrations/<timestamp>_add_public_read_email_verification_setting.sql`

**Step 1: Create the migration**

Apply this migration via Supabase MCP:

```sql
-- Allow any authenticated user to read the require_email_verification setting
-- Needed so proxy.ts can check this flag with the anon key session
CREATE POLICY "Anyone can read email verification setting"
  ON public.app_settings FOR SELECT
  USING (key = 'require_email_verification');
```

Note: This replaces the existing admin-only SELECT policy with a combined approach. Actually — the existing admin policy already grants admins SELECT on all rows. This new policy just adds a second SELECT policy for the single key. Postgres OR's multiple policies, so admins can still read everything and non-admins can read only this key.

**Step 2: Verify the migration applied**

Run: `SELECT * FROM app_settings WHERE key = 'require_email_verification';`

If no row exists yet (admin hasn't toggled it), that's fine — the proxy will fall back to the default (`true`).

**Step 3: Commit**

```bash
git add supabase/migrations/*_add_public_read_email_verification_setting.sql
git commit -m "feat: add public-read RLS for email verification setting"
```

---

### Task 2: Add `resendVerificationEmail` server action

**Files:**
- Modify: `src/features/auth/actions.ts`

**Step 1: Add the resend action**

Add this action at the bottom of `src/features/auth/actions.ts`:

```typescript
export async function resendVerificationEmail(
  _prev: { error?: string; message?: string } | null
) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user?.email) {
    return { error: "Not authenticated" };
  }

  const { error } = await supabase.auth.resend({
    type: "signup",
    email: user.email,
  });

  if (error) {
    return { error: error.message };
  }

  return { message: "Verification email sent. Check your inbox." };
}
```

**Step 2: Commit**

```bash
git add src/features/auth/actions.ts
git commit -m "feat: add resendVerificationEmail server action"
```

---

### Task 3: Create the `/verify-email` page

A page in the `(auth)` route group. Shows a card telling the user to check their email, with a resend button and a sign-out link.

**Files:**
- Create: `src/app/(auth)/verify-email/page.tsx`
- Create: `src/features/auth/components/verify-email-card.tsx`

**Step 1: Create the client component**

Create `src/features/auth/components/verify-email-card.tsx`:

```tsx
"use client";

import { useActionState } from "react";
import { resendVerificationEmail, signOut } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MailIcon } from "lucide-react";

export function VerifyEmailCard() {
  const [state, formAction, pending] = useActionState(
    resendVerificationEmail,
    null
  );

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-muted">
          <MailIcon className="size-6 text-muted-foreground" />
        </div>
        <CardTitle className="text-2xl">Check your email</CardTitle>
        <CardDescription>
          We sent a verification link to your email address. Click the link to
          verify your account and access the dashboard.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {state?.error && (
          <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
            {state.error}
          </div>
        )}
        {state?.message && (
          <div className="text-sm text-muted-foreground bg-muted p-3 rounded-md">
            {state.message}
          </div>
        )}
        <form action={formAction}>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Sending..." : "Resend verification email"}
          </Button>
        </form>
        <form action={signOut}>
          <Button type="submit" variant="ghost" className="w-full">
            Sign out
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Create the page**

Create `src/app/(auth)/verify-email/page.tsx`:

```tsx
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { VerifyEmailCard } from "@/features/auth/components/verify-email-card";

export default async function VerifyEmailPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // If not logged in, go to auth
  if (!user) {
    redirect("/auth");
  }

  // If already verified, go to dashboard
  if (user.email_confirmed_at) {
    redirect("/dashboard");
  }

  return <VerifyEmailCard />;
}
```

**Step 3: Commit**

```bash
git add src/features/auth/components/verify-email-card.tsx src/app/(auth)/verify-email/page.tsx
git commit -m "feat: add verify-email page with resend button"
```

---

### Task 4: Add verification check to proxy

Wire the actual enforcement into `src/lib/supabase/proxy.ts`. After the existing auth check, if the user is logged in and heading to `/dashboard/*`:
1. Check if `require_email_verification` is enabled
2. Check if `email_confirmed_at` is null
3. Check if user is an admin (exempt)
4. Redirect to `/verify-email` if all conditions met

**Files:**
- Modify: `src/lib/supabase/proxy.ts`

**Step 1: Add the verification gate**

Replace the full content of `src/lib/supabase/proxy.ts` with:

```typescript
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // IMPORTANT: Use getUser() not getSession() — getUser() revalidates the token
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Redirect unauthenticated users away from protected routes
  if (
    !user &&
    request.nextUrl.pathname.startsWith("/dashboard")
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth";
    return NextResponse.redirect(url);
  }

  // Redirect authenticated users away from auth pages (except reset-password and verify-email)
  if (
    user &&
    !request.nextUrl.pathname.startsWith("/reset-password") &&
    !request.nextUrl.pathname.startsWith("/verify-email") &&
    (request.nextUrl.pathname.startsWith("/auth") ||
      request.nextUrl.pathname.startsWith("/forgot-password"))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  // Email verification gate — only for dashboard routes
  if (user && request.nextUrl.pathname.startsWith("/dashboard")) {
    // Check if email is unverified
    if (!user.email_confirmed_at) {
      // Check if verification is required (read from app_settings)
      const { data: setting } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "require_email_verification")
        .single();

      // Default to true if no setting exists
      const requireVerification = setting ? setting.value === true : true;

      if (requireVerification) {
        // Check if user is admin (admins are exempt)
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();

        const isAdmin = profile?.role === "admin";

        if (!isAdmin) {
          const url = request.nextUrl.clone();
          url.pathname = "/verify-email";
          return NextResponse.redirect(url);
        }
      }
    }
  }

  return supabaseResponse;
}
```

Key changes from the original:
- Added `/verify-email` to the list of auth-page exceptions (so verified users on that page get redirected to dashboard, but unverified users aren't bounced)
- Added the email verification gate block after the existing redirects
- Reads `require_email_verification` from `app_settings` (uses the new public-read RLS policy)
- Queries `profiles.role` to check admin exemption
- Only does DB queries when email is actually unverified (fast path for verified users)

**Step 2: Verify by testing manually**

1. Enable `require_email_verification` in admin settings
2. Sign up a new user — should be redirected to `/verify-email`
3. Admin user should still access dashboard
4. Disable the flag — new unverified user should access dashboard

**Step 3: Commit**

```bash
git add src/lib/supabase/proxy.ts
git commit -m "feat: enforce email verification gate in proxy"
```

---

### Task 5: Update `(auth)` CLAUDE.md and app-template-status.md

**Files:**
- Modify: `src/app/(auth)/CLAUDE.md`
- Modify: `docs/app-template-status.md`

**Step 1: Update auth CLAUDE.md**

Add to the Gotchas section of `src/app/(auth)/CLAUDE.md`:

```
- `/verify-email` is an exception in `proxy.ts` — authenticated but unverified users must reach it (similar to `/reset-password`)
```

Add to the Patterns section:

```
- Verify-email page server-checks verification status — if already verified, redirects to `/dashboard`; if not logged in, redirects to `/auth`
```

**Step 2: Update app-template-status.md**

In the "User-Facing Gaps" table, change the email verification gate row status from the current description to:
```
| Email verification gate | Done | `require_email_verification` flag enforced in proxy — redirects unverified non-admin users to `/verify-email` |
```

In the "Current Todo" section, update item 3 (Enforce Feature Flags) to note that email verification is now done, only maintenance mode remains.

**Step 3: Commit**

```bash
git add src/app/(auth)/CLAUDE.md docs/app-template-status.md
git commit -m "docs: update status for email verification gate"
```
