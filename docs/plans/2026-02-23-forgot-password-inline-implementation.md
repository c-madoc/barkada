# Forgot Password Inline Slide Animation — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Move the forgot password flow into the AuthPanel component with a slide-up animation, keeping the user on `/auth` instead of navigating to `/forgot-password`.

**Architecture:** Add a third state (`"forgot"`) to AuthPanel. When triggered from sign-in, the sign-in form slides up/fades out and a forgot password form slides in from below. On success, auto-return to sign-in after 3 seconds. Pure CSS transitions, no new libraries.

**Tech Stack:** React 19 (useActionState, useState, useEffect), Tailwind CSS v4 transitions, existing `requestPasswordReset` server action.

---

### Task 1: Replace boolean state with three-value mode state

**Files:**
- Modify: `src/features/auth/components/auth-panel.tsx:157-158`

**Step 1: Change state from boolean to union type**

Replace:
```tsx
const [isSignIn, setIsSignIn] = useState(mode === "signin");
```

With:
```tsx
type AuthMode = "signin" | "signup" | "forgot";
const [authMode, setAuthMode] = useState<AuthMode>(
  mode === "signin" ? "signin" : "signup"
);
const isSignIn = authMode === "signin" || authMode === "forgot";
const isForgot = authMode === "forgot";
```

Note: `isSignIn` is derived so that when in `"forgot"` mode, the overlay panel stays in its sign-in position (covering the left/sign-up side). All existing references to `isSignIn` and `setIsSignIn(!isSignIn)` continue to work.

**Step 2: Update the toggle button handlers**

Replace all occurrences of `setIsSignIn(!isSignIn)` (there are 2 — one desktop overlay, one mobile panel) with:
```tsx
onClick={() => setAuthMode(isSignIn ? "signup" : "signin")}
```

This ensures clicking the overlay toggle always goes between signin/signup (never to forgot), and also resets from forgot mode if the user somehow gets there.

**Step 3: Verify the app compiles**

Run: `npm run dev` and check `/auth` loads without errors. Sign-in/sign-up toggle should work identically to before.

**Step 4: Commit**

```bash
git add src/features/auth/components/auth-panel.tsx
git commit -m "refactor: replace isSignIn boolean with three-value authMode state"
```

---

### Task 2: Create the inline ForgotPasswordForm component

**Files:**
- Modify: `src/features/auth/components/auth-panel.tsx` (add new component before `AuthPanel`)

**Step 1: Add the `requestPasswordReset` import**

Add to the existing import from actions:
```tsx
import { signIn, signUp, requestPasswordReset } from "@/features/auth/actions";
```

**Step 2: Add the ForgotPasswordInline component**

Add this component after `SignInForm` and before `AuthPanel`:

```tsx
function ForgotPasswordInline({
  onBack,
}: {
  onBack: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    async (_prev: { error?: string; message?: string } | null, formData: FormData) => {
      const result = await requestPasswordReset(_prev, formData);
      return result ?? null;
    },
    null
  );

  useEffect(() => {
    if (state?.message) {
      const timer = setTimeout(() => {
        onBack();
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [state?.message, onBack]);

  return (
    <div className="space-y-4">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold tracking-tight">Reset password</h1>
        <p className="text-sm text-muted-foreground">
          Enter your email and we&apos;ll send you a reset link
        </p>
      </div>
      {state?.error && (
        <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
          {state.error}
        </div>
      )}
      {state?.message ? (
        <div className="text-sm text-muted-foreground bg-muted p-3 rounded-md text-center">
          {state.message}
        </div>
      ) : (
        <form action={formAction} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="forgot-email">Email</Label>
            <Input
              id="forgot-email"
              name="email"
              type="email"
              placeholder="you@example.com"
              required
            />
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Sending..." : "Send reset link"}
          </Button>
        </form>
      )}
      <p className="text-sm text-center">
        <button
          type="button"
          onClick={onBack}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          Back to sign in
        </button>
      </p>
    </div>
  );
}
```

**Step 3: Add `useEffect` and `useCallback` to the React import**

Update:
```tsx
import { useState, useActionState, useEffect, useCallback } from "react";
```

**Step 4: Commit**

```bash
git add src/features/auth/components/auth-panel.tsx
git commit -m "feat: add inline ForgotPasswordInline component with auto-return"
```

---

### Task 3: Update SignInForm to trigger forgot mode instead of navigating

**Files:**
- Modify: `src/features/auth/components/auth-panel.tsx` (SignInForm + AuthPanel)

**Step 1: Add `onForgot` prop to SignInForm**

Change the SignInForm signature:
```tsx
function SignInForm({ onForgot }: { onForgot: () => void }) {
```

**Step 2: Replace the forgot password Link with a button**

In SignInForm, replace:
```tsx
<p className="text-sm text-center">
  <Link href="/forgot-password" className="text-muted-foreground hover:text-foreground transition-colors">
    Forgot your password?
  </Link>
</p>
```

With:
```tsx
<p className="text-sm text-center">
  <button
    type="button"
    onClick={onForgot}
    className="text-muted-foreground hover:text-foreground transition-colors"
  >
    Forgot your password?
  </button>
</p>
```

**Step 3: Create the onForgot callback in AuthPanel**

Inside `AuthPanel`, before the return:
```tsx
const handleForgot = useCallback(() => setAuthMode("forgot"), []);
const handleBackToSignIn = useCallback(() => setAuthMode("signin"), []);
```

**Step 4: Pass onForgot to all SignInForm usages**

There are 2 `<SignInForm />` calls (desktop + mobile). Update both to:
```tsx
<SignInForm onForgot={handleForgot} />
```

**Step 5: Commit**

```bash
git add src/features/auth/components/auth-panel.tsx
git commit -m "feat: wire forgot password button to authMode state"
```

---

### Task 4: Add slide-up animation for desktop layout

**Files:**
- Modify: `src/features/auth/components/auth-panel.tsx` (desktop section ~lines 210-218)

**Step 1: Wrap sign-in form area with overflow hidden and relative positioning**

The sign-in form container (right side, desktop) needs `overflow-hidden` and `relative` so the slide animation is clipped. Replace the current sign-in form desktop section:

```tsx
{/* Sign In form — right side */}
<div
  className="absolute inset-y-0 right-0 w-1/2 flex items-center justify-center p-8 transition-opacity duration-500"
  style={{ opacity: isSignIn ? 1 : 0, pointerEvents: isSignIn ? "auto" : "none" }}
>
  <div className="w-full max-w-sm">
    <SignInForm />
  </div>
</div>
```

With:

```tsx
{/* Sign In / Forgot Password — right side */}
<div
  className="absolute inset-y-0 right-0 w-1/2 overflow-hidden transition-opacity duration-500"
  style={{ opacity: isSignIn ? 1 : 0, pointerEvents: isSignIn ? "auto" : "none" }}
>
  {/* Sign In form */}
  <div
    className="absolute inset-0 flex items-center justify-center p-8 transition-all duration-500 ease-in-out"
    style={{
      transform: isForgot ? "translateY(-100%)" : "translateY(0)",
      opacity: isForgot ? 0 : 1,
    }}
  >
    <div className="w-full max-w-sm">
      <SignInForm onForgot={handleForgot} />
    </div>
  </div>

  {/* Forgot Password form */}
  <div
    className="absolute inset-0 flex items-center justify-center p-8 transition-all duration-500 ease-in-out"
    style={{
      transform: isForgot ? "translateY(0)" : "translateY(100%)",
      opacity: isForgot ? 1 : 0,
      pointerEvents: isForgot ? "auto" : "none",
    }}
  >
    <div className="w-full max-w-sm">
      <ForgotPasswordInline onBack={handleBackToSignIn} />
    </div>
  </div>
</div>
```

**Step 2: Verify desktop animation**

Run: `npm run dev`, go to `/auth?mode=signin`. Click "Forgot your password?" — sign-in form should slide up, forgot form should slide in from below. Click "Back to sign in" — should reverse.

**Step 3: Commit**

```bash
git add src/features/auth/components/auth-panel.tsx
git commit -m "feat: add slide-up animation for forgot password on desktop"
```

---

### Task 5: Add slide-up animation for mobile layout

**Files:**
- Modify: `src/features/auth/components/auth-panel.tsx` (mobile section ~lines 260-269)

**Step 1: Update mobile sign-in form section**

Replace the mobile sign-in form container:

```tsx
{/* Sign In form */}
<div
  className="absolute inset-0 flex items-center justify-center p-6 transition-opacity duration-500"
  style={{ opacity: isSignIn ? 1 : 0, pointerEvents: isSignIn ? "auto" : "none" }}
>
  <div className="w-full max-w-sm">
    <SignInForm />
  </div>
</div>
```

With:

```tsx
{/* Sign In / Forgot Password */}
<div
  className="absolute inset-0 overflow-hidden transition-opacity duration-500"
  style={{ opacity: isSignIn ? 1 : 0, pointerEvents: isSignIn ? "auto" : "none" }}
>
  {/* Sign In form */}
  <div
    className="absolute inset-0 flex items-center justify-center p-6 transition-all duration-500 ease-in-out"
    style={{
      transform: isForgot ? "translateY(-100%)" : "translateY(0)",
      opacity: isForgot ? 0 : 1,
    }}
  >
    <div className="w-full max-w-sm">
      <SignInForm onForgot={handleForgot} />
    </div>
  </div>

  {/* Forgot Password form */}
  <div
    className="absolute inset-0 flex items-center justify-center p-6 transition-all duration-500 ease-in-out"
    style={{
      transform: isForgot ? "translateY(0)" : "translateY(100%)",
      opacity: isForgot ? 1 : 0,
      pointerEvents: isForgot ? "auto" : "none",
    }}
  >
    <div className="w-full max-w-sm">
      <ForgotPasswordInline onBack={handleBackToSignIn} />
    </div>
  </div>
</div>
```

**Step 2: Verify mobile animation**

Run: `npm run dev`, resize browser to mobile width (< 768px). Navigate to `/auth?mode=signin`. Click "Forgot your password?" — same slide-up behavior. Click "Back to sign in" — reverses.

**Step 3: Commit**

```bash
git add src/features/auth/components/auth-panel.tsx
git commit -m "feat: add slide-up animation for forgot password on mobile"
```

---

### Task 6: Final verification and cleanup commit

**Files:**
- Verify: `src/features/auth/components/auth-panel.tsx`

**Step 1: Verify the complete flow end-to-end**

1. Go to `/auth` — sign-up form shows (default)
2. Click "Sign In" on overlay — slides to sign-in form
3. Click "Forgot your password?" — sign-in slides up, forgot form slides in
4. Enter email, submit — shows "Check your email" message
5. After ~3 seconds — auto-slides back to sign-in
6. Toggle to sign-up and back — should work normally
7. Test mobile layout at < 768px width — same flow
8. Go to `/auth?mode=signin` — starts on sign-in, forgot flow works
9. Verify `/forgot-password` standalone page still works

**Step 2: Check the Link import is still needed**

`Link` is still used for the app name link and in SignUpForm (terms/privacy links), so the import stays.

**Step 3: Remove unused imports if any**

If `Link` is no longer imported in places it's not used, clean up. (It should still be needed.)

**Step 4: Final commit if any cleanup was needed**

```bash
git add src/features/auth/components/auth-panel.tsx
git commit -m "feat: inline forgot password with slide animation in auth panel"
```
