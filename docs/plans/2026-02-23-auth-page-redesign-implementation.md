# Auth Page Redesign Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace separate /login and /signup pages with a single /auth page featuring an animated sliding overlay panel.

**Architecture:** Single "use client" component (`auth-panel.tsx`) manages both forms and a CSS-animated overlay. A thin server page (`/auth/page.tsx`) reads searchParams and passes them down. All `/login` and `/signup` references across the codebase update to `/auth`.

**Tech Stack:** React 19 `useActionState`, Tailwind CSS transitions, ShadCN Checkbox component

---

### Task 1: Add ShadCN Checkbox component

**Files:**
- Create: `src/components/ui/checkbox.tsx`

**Step 1: Install the checkbox component**

Run: `npx shadcn@latest add checkbox`

This will create `src/components/ui/checkbox.tsx` automatically.

**Step 2: Verify the file was created**

Run: `ls src/components/ui/checkbox.tsx`
Expected: File exists

**Step 3: Commit**

```bash
git add src/components/ui/checkbox.tsx
git commit -m "feat: add ShadCN checkbox component"
```

---

### Task 2: Create the auth-panel component

**Files:**
- Create: `src/features/auth/components/auth-panel.tsx`

**Step 1: Create the animated auth panel component**

Create `src/features/auth/components/auth-panel.tsx` with the full two-panel layout:

```tsx
"use client";

import { useState, useActionState } from "react";
import { signIn, signUp } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import Link from "next/link";

function SignUpForm() {
  const [agreed, setAgreed] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (_prev: { error: string } | null, formData: FormData) => {
      const result = await signUp(formData);
      return result ?? null;
    },
    null
  );

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold tracking-tight">Create an account</h1>
        <p className="text-sm text-muted-foreground">
          Enter your details to get started
        </p>
      </div>
      {state?.error && (
        <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
          {state.error}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="first_name">First name</Label>
          <Input
            id="first_name"
            name="first_name"
            placeholder="John"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="last_name">Last name</Label>
          <Input
            id="last_name"
            name="last_name"
            placeholder="Doe"
            required
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="signup-email">Email</Label>
        <Input
          id="signup-email"
          name="email"
          type="email"
          placeholder="you@example.com"
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="signup-password">Password</Label>
        <Input
          id="signup-password"
          name="password"
          type="password"
          placeholder="Create a password"
          required
          minLength={6}
        />
      </div>
      <div className="flex items-start gap-2">
        <Checkbox
          id="terms"
          checked={agreed}
          onCheckedChange={(checked) => setAgreed(checked === true)}
          required
        />
        <Label htmlFor="terms" className="text-sm leading-snug font-normal">
          I agree to the{" "}
          <Link href="/terms" className="text-primary underline">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-primary underline">
            Privacy Policy
          </Link>
        </Label>
      </div>
      <Button type="submit" className="w-full" disabled={pending || !agreed}>
        {pending ? "Creating account..." : "Create account"}
      </Button>
    </form>
  );
}

function SignInForm() {
  const [state, formAction, pending] = useActionState(
    async (_prev: { error: string } | null, formData: FormData) => {
      const result = await signIn(formData);
      return result ?? null;
    },
    null
  );

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
        <p className="text-sm text-muted-foreground">
          Enter your email and password to access your account
        </p>
      </div>
      {state?.error && (
        <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
          {state.error}
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="signin-email">Email</Label>
        <Input
          id="signin-email"
          name="email"
          type="email"
          placeholder="you@example.com"
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="signin-password">Password</Label>
        <Input
          id="signin-password"
          name="password"
          type="password"
          placeholder="Your password"
          required
          minLength={6}
        />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}

export function AuthPanel({ message }: { message?: string }) {
  const [isSignIn, setIsSignIn] = useState(false);

  return (
    <div className="w-full max-w-4xl mx-auto">
      {message && (
        <div className="text-sm text-muted-foreground bg-muted p-3 rounded-md text-center mb-4">
          {message}
        </div>
      )}

      {/* Desktop layout (md+) */}
      <div className="hidden md:block">
        <div className="relative w-full rounded-xl shadow-lg border overflow-hidden bg-card" style={{ minHeight: "520px" }}>
          {/* Sign Up form — left side */}
          <div
            className="absolute inset-y-0 left-0 w-1/2 flex items-center justify-center p-8 transition-opacity duration-500"
            style={{ opacity: isSignIn ? 0 : 1, pointerEvents: isSignIn ? "none" : "auto" }}
          >
            <div className="w-full max-w-sm">
              <SignUpForm />
            </div>
          </div>

          {/* Sign In form — right side */}
          <div
            className="absolute inset-y-0 right-0 w-1/2 flex items-center justify-center p-8 transition-opacity duration-500"
            style={{ opacity: isSignIn ? 1 : 0, pointerEvents: isSignIn ? "auto" : "none" }}
          >
            <div className="w-full max-w-sm">
              <SignInForm />
            </div>
          </div>

          {/* Sliding overlay panel */}
          <div
            className="absolute inset-y-0 w-1/2 bg-primary text-primary-foreground flex items-center justify-center p-8 transition-transform duration-500 ease-in-out z-10"
            style={{ right: 0, transform: isSignIn ? "translateX(-100%)" : "translateX(0)" }}
          >
            <div className="text-center space-y-6">
              <h2 className="text-3xl font-bold">
                {isSignIn ? "Hello, Friend!" : "Welcome Back!"}
              </h2>
              <p className="text-primary-foreground/80">
                {isSignIn
                  ? "Enter your personal details and start your journey with us"
                  : "Already have an account? Sign in to pick up where you left off"}
              </p>
              <Button
                variant="outline"
                className="border-primary-foreground text-primary-foreground hover:bg-primary-foreground hover:text-primary"
                onClick={() => setIsSignIn(!isSignIn)}
              >
                {isSignIn ? "Sign Up" : "Sign In"}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile layout (below md) */}
      <div className="block md:hidden">
        <div className="relative w-full rounded-xl shadow-lg border overflow-hidden bg-card" style={{ minHeight: "580px" }}>
          {/* Forms area — top */}
          <div className="relative" style={{ minHeight: "460px" }}>
            {/* Sign Up form */}
            <div
              className="absolute inset-0 flex items-center justify-center p-6 transition-opacity duration-500"
              style={{ opacity: isSignIn ? 0 : 1, pointerEvents: isSignIn ? "none" : "auto" }}
            >
              <div className="w-full max-w-sm">
                <SignUpForm />
              </div>
            </div>

            {/* Sign In form */}
            <div
              className="absolute inset-0 flex items-center justify-center p-6 transition-opacity duration-500"
              style={{ opacity: isSignIn ? 1 : 0, pointerEvents: isSignIn ? "auto" : "none" }}
            >
              <div className="w-full max-w-sm">
                <SignInForm />
              </div>
            </div>
          </div>

          {/* Bottom panel */}
          <div className="bg-primary text-primary-foreground p-6 text-center space-y-3">
            <h2 className="text-xl font-bold">
              {isSignIn ? "Hello, Friend!" : "Welcome Back!"}
            </h2>
            <p className="text-sm text-primary-foreground/80">
              {isSignIn
                ? "Enter your personal details and start your journey with us"
                : "Already have an account? Sign in to pick up where you left off"}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="border-primary-foreground text-primary-foreground hover:bg-primary-foreground hover:text-primary"
              onClick={() => setIsSignIn(!isSignIn)}
            >
              {isSignIn ? "Sign Up" : "Sign In"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
```

**Step 2: Verify no TypeScript errors**

Run: `npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: No errors related to auth-panel.tsx

**Step 3: Commit**

```bash
git add src/features/auth/components/auth-panel.tsx
git commit -m "feat: add animated auth panel component with sliding overlay"
```

---

### Task 3: Create the /auth page and update the auth layout

**Files:**
- Create: `src/app/(auth)/auth/page.tsx`
- Modify: `src/app/(auth)/layout.tsx`

**Step 1: Create the /auth page**

Create `src/app/(auth)/auth/page.tsx`:

```tsx
import { AuthPanel } from "@/features/auth/components/auth-panel";

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const { message } = await searchParams;

  return <AuthPanel message={message} />;
}
```

**Step 2: Update the auth layout for wider content**

Modify `src/app/(auth)/layout.tsx` — the existing layout constrains to centered with `p-4`, which is fine, but we need to ensure there's enough horizontal room for the wide panel:

```tsx
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 md:p-8">
      {children}
    </div>
  );
}
```

**Step 3: Verify the page renders without errors**

Run: `npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: No errors

**Step 4: Commit**

```bash
git add src/app/(auth)/auth/page.tsx src/app/(auth)/layout.tsx
git commit -m "feat: add /auth page with wider layout padding"
```

---

### Task 4: Update all /login and /signup references

**Files:**
- Modify: `src/lib/supabase/proxy.ts` (lines 39, 46-47)
- Modify: `src/features/auth/actions.ts` (line 46)
- Modify: `src/app/(auth)/callback/route.ts` (line 17)
- Modify: `src/app/(dashboard)/dashboard/page.tsx` (line 12)
- Modify: `src/app/(dashboard)/settings/page.tsx` (line 13)
- Modify: `src/app/(dashboard)/settings/notifications/page.tsx` (line 13)
- Modify: `src/app/(marketing)/page.tsx` (lines 12, 15, 33, 36)
- Modify: `src/app/(marketing)/[slug]/page.tsx` (lines 43, 46)

**Step 1: Update proxy.ts**

In `src/lib/supabase/proxy.ts`:

- Line 39: Change `url.pathname = "/login"` → `url.pathname = "/auth"`
- Lines 46-47: Change the auth page path checks:
  ```
  request.nextUrl.pathname.startsWith("/login") ||
  request.nextUrl.pathname.startsWith("/signup")
  ```
  →
  ```
  request.nextUrl.pathname.startsWith("/auth")
  ```

**Step 2: Update actions.ts**

In `src/features/auth/actions.ts`:

- Line 46: Change `redirect("/login?message=Check your email to confirm your account")` → `redirect("/auth?message=Check your email to confirm your account")`

**Step 3: Update callback route**

In `src/app/(auth)/callback/route.ts`:

- Line 17: Change `${origin}/login?message=Could not authenticate` → `${origin}/auth?message=Could not authenticate`

**Step 4: Update dashboard safety-net redirects**

In `src/app/(dashboard)/dashboard/page.tsx`:
- Line 12: Change `redirect("/login")` → `redirect("/auth")`

In `src/app/(dashboard)/settings/page.tsx`:
- Line 13: Change `redirect("/login")` → `redirect("/auth")`

In `src/app/(dashboard)/settings/notifications/page.tsx`:
- Line 13: Change `redirect("/login")` → `redirect("/auth")`

**Step 5: Update marketing page links**

In `src/app/(marketing)/page.tsx`:
- Line 12: Change `href="/login"` → `href="/auth"`
- Line 15: Change `href="/signup"` → `href="/auth"`
- Line 33: Change `href="/signup"` → `href="/auth"`
- Line 36: Change `href="/login"` → `href="/auth"`

In `src/app/(marketing)/[slug]/page.tsx`:
- Line 43: Change `href="/login"` → `href="/auth"`
- Line 46: Change `href="/signup"` → `href="/auth"`

**Step 6: Verify no stale references remain**

Run: `grep -r '"/login"' src/ --include="*.tsx" --include="*.ts" | grep -v node_modules | grep -v CLAUDE.md`
Run: `grep -r '"/signup"' src/ --include="*.tsx" --include="*.ts" | grep -v node_modules | grep -v CLAUDE.md`
Expected: No results for either (the old form components still exist but will be removed in next task)

**Step 7: Verify TypeScript compiles**

Run: `npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: No errors

**Step 8: Commit**

```bash
git add src/lib/supabase/proxy.ts src/features/auth/actions.ts src/app/(auth)/callback/route.ts src/app/(dashboard)/dashboard/page.tsx src/app/(dashboard)/settings/page.tsx src/app/(dashboard)/settings/notifications/page.tsx src/app/(marketing)/page.tsx "src/app/(marketing)/[slug]/page.tsx"
git commit -m "refactor: update all /login and /signup references to /auth"
```

---

### Task 5: Remove old login/signup pages and form components

**Files:**
- Delete: `src/app/(auth)/login/page.tsx`
- Delete: `src/app/(auth)/signup/page.tsx`
- Delete: `src/features/auth/components/login-form.tsx`
- Delete: `src/features/auth/components/signup-form.tsx`

**Step 1: Delete old files**

```bash
rm src/app/(auth)/login/page.tsx
rm src/app/(auth)/signup/page.tsx
rm src/features/auth/components/login-form.tsx
rm src/features/auth/components/signup-form.tsx
rmdir src/app/(auth)/login
rmdir src/app/(auth)/signup
```

**Step 2: Verify no imports reference the deleted files**

Run: `grep -r 'login-form\|signup-form\|LoginForm\|SignupForm' src/ --include="*.tsx" --include="*.ts" | grep -v node_modules | grep -v CLAUDE.md`
Expected: No results (the old exports are no longer imported anywhere)

**Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: No errors

**Step 4: Commit**

```bash
git add -A src/app/(auth)/login src/app/(auth)/signup src/features/auth/components/login-form.tsx src/features/auth/components/signup-form.tsx
git commit -m "refactor: remove old login/signup pages and form components"
```

---

### Task 6: Update CLAUDE.md documentation

**Files:**
- Modify: `src/app/(auth)/CLAUDE.md`
- Modify: `src/app/CLAUDE.md` (auth page container width)

**Step 1: Update auth CLAUDE.md**

Replace the auth CLAUDE.md to reflect the new architecture:

- Single `/auth` page instead of `/login` and `/signup`
- `auth-panel.tsx` contains both forms with animated overlay
- Client-side panel switching, no page navigation
- Remove references to `/login` and `/signup` routes
- Keep callback route and searchParams pattern docs

**Step 2: Update app CLAUDE.md**

In the Container Widths table, update the auth pages row:
- Change `max-w-md mx-auto` centered (448px) → `max-w-4xl mx-auto` (896px) for the new wide panel

**Step 3: Commit**

```bash
git add src/app/(auth)/CLAUDE.md src/app/CLAUDE.md
git commit -m "docs: update CLAUDE.md files for auth page redesign"
```

---

### Task 7: Visual testing and polish

**Step 1: Start the dev server and test**

Run: `npm run dev`

Test in browser at `http://localhost:3000/auth`:
1. Default view shows sign-up form on left, branded overlay on right
2. Click "Sign In" on overlay — overlay slides left, sign-in form appears on right
3. Click "Sign Up" on overlay — overlay slides back right
4. Terms checkbox must be checked before sign-up button is enabled
5. Error states work for both forms (try submitting with invalid data)
6. Message banner appears when `?message=` param is present

**Step 2: Test mobile responsiveness**

Open browser DevTools responsive mode:
- 375px width: Single column, form on top, branded panel at bottom
- 768px width: Should switch to two-column desktop layout
- Test switching between forms on mobile

**Step 3: Test routing**

- Visit `/dashboard` while logged out → redirects to `/auth`
- Visit `/auth` while logged in → redirects to `/dashboard`
- Sign up → redirects to `/auth?message=Check your email...`
- Marketing page "Sign In" / "Sign Up" links → go to `/auth`

**Step 4: Fix any visual issues found and commit**

```bash
git add -A
git commit -m "fix: auth page visual polish"
```
