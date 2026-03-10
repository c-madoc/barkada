# Password Reset Flow Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add forgot-password and reset-password pages so users can recover their accounts via Supabase's built-in PKCE email flow.

**Architecture:** User requests reset on `/forgot-password`, Supabase sends email with PKCE code linking to existing `/callback?next=/reset-password`, callback exchanges code for session and redirects, user sets new password on `/reset-password` and lands on `/dashboard`. No database changes needed.

**Tech Stack:** Next.js 16 App Router, Supabase Auth (`resetPasswordForEmail`, `updateUser`), React 19 `useActionState`, ShadCN UI (Card, Input, Label, Button)

**Design doc:** `docs/plans/2026-02-23-password-reset-design.md`

---

### Task 1: Add server actions for password reset

**Files:**
- Modify: `src/features/auth/actions.ts`

**Step 1: Add `requestPasswordReset` action**

Add to the end of `src/features/auth/actions.ts`:

```typescript
export async function requestPasswordReset(
  _prev: { error?: string; message?: string } | null,
  formData: FormData
) {
  const supabase = await createClient();
  const email = formData.get("email") as string;

  if (!email) {
    return { error: "Email is required" };
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/callback?next=/reset-password`,
  });

  if (error) {
    return { error: error.message };
  }

  // Always show the same message to prevent email enumeration
  return {
    message:
      "If an account exists with that email, you'll receive a reset link.",
  };
}
```

**Step 2: Add `resetPassword` action**

Add below `requestPasswordReset` in the same file:

```typescript
export async function resetPassword(
  _prev: { error?: string } | null,
  formData: FormData
) {
  const supabase = await createClient();
  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirm_password") as string;

  if (!password || password.length < 8) {
    return { error: "Password must be at least 8 characters" };
  }

  if (password !== confirmPassword) {
    return { error: "Passwords do not match" };
  }

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}
```

**Step 3: Commit**

```bash
git add src/features/auth/actions.ts
git commit -m "feat(auth): add requestPasswordReset and resetPassword server actions"
```

---

### Task 2: Create the forgot-password form component

**Files:**
- Create: `src/features/auth/components/forgot-password-form.tsx`

**Step 1: Create the component**

Pattern reference: `src/features/auth/components/login-form.tsx` — same `useActionState` pattern, Card layout, inline error/message display.

```tsx
"use client";

import { useActionState } from "react";
import { requestPasswordReset } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import Link from "next/link";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(requestPasswordReset, null);

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">Reset your password</CardTitle>
        <CardDescription>
          Enter your email and we&apos;ll send you a reset link
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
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
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder="you@example.com"
              required
            />
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Sending..." : "Send reset link"}
          </Button>
          <p className="text-sm text-center text-muted-foreground">
            Remember your password?{" "}
            <Link href="/login" className="text-primary underline">
              Sign in
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Commit**

```bash
git add src/features/auth/components/forgot-password-form.tsx
git commit -m "feat(auth): add ForgotPasswordForm component"
```

---

### Task 3: Create the forgot-password page

**Files:**
- Create: `src/app/(auth)/forgot-password/page.tsx`

**Step 1: Create the page**

Pattern reference: `src/app/(auth)/login/page.tsx` — thin wrapper around the form component.

```tsx
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
```

**Step 2: Commit**

```bash
git add src/app/(auth)/forgot-password/page.tsx
git commit -m "feat(auth): add /forgot-password page"
```

---

### Task 4: Create the reset-password form component

**Files:**
- Create: `src/features/auth/components/reset-password-form.tsx`

**Step 1: Create the component**

Pattern reference: `src/features/auth/components/login-form.tsx` for `useActionState` pattern. Validation UX (inline mismatch message) from `src/features/settings/components/password-form.tsx`.

```tsx
"use client";

import { useState } from "react";
import { useActionState } from "react";
import { resetPassword } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [state, formAction, pending] = useActionState(resetPassword, null);

  const isValid = password.length >= 8 && password === confirmPassword;

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">Set new password</CardTitle>
        <CardDescription>
          Enter your new password below
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {state?.error && (
            <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
              {state.error}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="password">New password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              placeholder="Minimum 8 characters"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm_password">Confirm password</Label>
            <Input
              id="confirm_password"
              name="confirm_password"
              type="password"
              placeholder="Confirm your new password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            {confirmPassword && password !== confirmPassword && (
              <p className="text-sm text-destructive">
                Passwords do not match
              </p>
            )}
          </div>
          <Button type="submit" className="w-full" disabled={!isValid || pending}>
            {pending ? "Resetting..." : "Reset password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Commit**

```bash
git add src/features/auth/components/reset-password-form.tsx
git commit -m "feat(auth): add ResetPasswordForm component"
```

---

### Task 5: Create the reset-password page

**Files:**
- Create: `src/app/(auth)/reset-password/page.tsx`

**Step 1: Create the page**

Same thin wrapper pattern.

```tsx
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export default function ResetPasswordPage() {
  return <ResetPasswordForm />;
}
```

**Step 2: Commit**

```bash
git add src/app/(auth)/reset-password/page.tsx
git commit -m "feat(auth): add /reset-password page"
```

---

### Task 6: Update proxy to allow authenticated users on /reset-password

**Files:**
- Modify: `src/lib/supabase/proxy.ts:43-52`

**Step 1: Add exception for `/reset-password`**

In `src/lib/supabase/proxy.ts`, the authenticated-user redirect block (lines 43-52) currently redirects from `/login` and `/signup`. Add a condition to exclude `/reset-password`:

Change:

```typescript
  // Redirect authenticated users away from auth pages
  if (
    user &&
    (request.nextUrl.pathname.startsWith("/login") ||
      request.nextUrl.pathname.startsWith("/signup"))
  ) {
```

To:

```typescript
  // Redirect authenticated users away from auth pages (except reset-password)
  if (
    user &&
    !request.nextUrl.pathname.startsWith("/reset-password") &&
    (request.nextUrl.pathname.startsWith("/login") ||
      request.nextUrl.pathname.startsWith("/signup") ||
      request.nextUrl.pathname.startsWith("/forgot-password"))
  ) {
```

Note: This also adds `/forgot-password` to the redirect list — authenticated users who navigate to forgot-password should go to dashboard instead (they can change their password in settings). The `/reset-password` exception is critical because users arrive there with an active session from the PKCE callback.

**Step 2: Commit**

```bash
git add src/lib/supabase/proxy.ts
git commit -m "feat(auth): update proxy to handle password reset routes"
```

---

### Task 7: Add "Forgot password?" link to login form

**Files:**
- Modify: `src/features/auth/components/login-form.tsx:60-61`

**Step 1: Add the link**

In `src/features/auth/components/login-form.tsx`, add a "Forgot password?" link between the password field and the submit button. After the password `</div>` (line 60) and before the `<Button>` (line 62):

```tsx
          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-sm text-muted-foreground underline hover:text-foreground"
            >
              Forgot password?
            </Link>
          </div>
```

This goes between the password input div and the submit button.

**Step 2: Commit**

```bash
git add src/features/auth/components/login-form.tsx
git commit -m "feat(auth): add forgot password link to login form"
```

---

### Task 8: Update auth CLAUDE.md with password reset context

**Files:**
- Modify: `src/features/auth/CLAUDE.md`
- Modify: `src/app/(auth)/CLAUDE.md`

**Step 1: Update `src/features/auth/CLAUDE.md`**

Add to the **Patterns** section:

```markdown
- `requestPasswordReset` always returns the same success message regardless of whether the email exists — prevents email enumeration
- `resetPassword` follows the same validation as `updatePassword` in settings (8-char min, confirm match) but redirects to `/dashboard` on success
- Password reset uses PKCE flow: Supabase email → `/callback?next=/reset-password` → session exchange → `/reset-password` page
```

**Step 2: Update `src/app/(auth)/CLAUDE.md`**

Add to the **Gotchas** section:

```markdown
- `/reset-password` is an exception in `proxy.ts` — authenticated users must reach it (they just got a session from the PKCE callback)
- `/forgot-password` redirects authenticated users to `/dashboard` (use settings password change instead)
```

**Step 3: Commit**

```bash
git add src/features/auth/CLAUDE.md src/app/(auth)/CLAUDE.md
git commit -m "docs: update auth CLAUDE.md files with password reset context"
```

---

### Task 9: Manual smoke test

**No files changed — testing only.**

**Step 1: Start the dev server**

```bash
npm run dev
```

**Step 2: Test forgot-password page**

1. Navigate to `http://localhost:3000/forgot-password`
2. Verify: centered card layout, email input, "Send reset link" button, "Sign in" link
3. Submit with an email — should show "If an account exists..." message
4. Submit with empty email — browser validation prevents submission

**Step 3: Test login form link**

1. Navigate to `http://localhost:3000/login`
2. Verify: "Forgot password?" link appears between password field and sign-in button
3. Click it — navigates to `/forgot-password`

**Step 4: Test proxy redirects**

1. Log in to the app
2. Navigate to `http://localhost:3000/forgot-password` — should redirect to `/dashboard`
3. Navigate to `http://localhost:3000/reset-password` — should NOT redirect (exception works)

**Step 5: Test the full reset flow (requires Supabase Inbucket)**

1. Open Inbucket at `http://127.0.0.1:54324` (local Supabase email viewer)
2. Sign out, go to `/forgot-password`
3. Enter an email that exists in the system
4. Open Inbucket, find the reset email, click the link
5. Should land on `/reset-password` with an active session
6. Enter new password (8+ chars) + confirm, submit
7. Should redirect to `/dashboard`
8. Sign out and sign in with the new password — should work

**Step 6: Test validation on reset-password form**

1. Get to `/reset-password` via the flow above
2. Enter password < 8 chars — button should be disabled
3. Enter mismatched passwords — "Passwords do not match" should appear inline
4. Enter valid matching passwords — button enables, submit works
