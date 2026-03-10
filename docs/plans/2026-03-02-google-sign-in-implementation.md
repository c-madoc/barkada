# Google Sign-In Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add Google Sign-In to both web (Next.js) and mobile (Expo) apps using Supabase's native OAuth with automatic identity linking.

**Architecture:** Supabase handles the OAuth flow and identity linking. Web uses `signInWithOAuth` (browser redirect), mobile uses `@react-native-google-signin/google-signin` with `signInWithIdToken` (native sheet). A new `accept_invite_by_token()` RPC handles invite tracking through OAuth flows.

**Tech Stack:** Supabase Auth (Google provider), Next.js 16 (App Router), Expo 55, `@react-native-google-signin/google-signin`, NativeWind

---

### Task 1: Enable Google Provider in Supabase Config

**Files:**
- Modify: `supabase/config.toml:314-327`

**Step 1: Add Google provider config**

Replace the `[auth.external.apple]` section and add a Google section before it. Find the line:

```toml
[auth.external.apple]
enabled = false
client_id = ""
```

Add the Google provider block **before** the Apple block (around line 314):

```toml
[auth.external.google]
enabled = true
client_id = "env(GOOGLE_CLIENT_ID)"
# DO NOT commit your OAuth provider secret to git. Use environment variable substitution instead:
secret = "env(GOOGLE_CLIENT_SECRET)"
# Overrides the default auth redirectUrl.
redirect_uri = ""
# Overrides the default auth provider URL.
url = ""
# If enabled, the nonce check will be skipped. Required for local sign in with Google auth.
skip_nonce_check = true
```

Note: `skip_nonce_check = true` is needed for local development and for the mobile native `signInWithIdToken` flow (the native Google SDK doesn't support custom nonces).

**Step 2: Add placeholder env vars to root `.env`**

Read the current `.env` file at the repo root. Add these lines (with placeholder values):

```
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
```

**Step 3: Verify config loads**

Run: `npx supabase stop && npx supabase start`

Expected: Supabase starts without config errors. Check the auth service starts cleanly.

**Step 4: Commit**

```bash
git add supabase/config.toml
git commit -m "feat(auth): enable Google OAuth provider in Supabase config"
```

Do NOT commit the `.env` file.

---

### Task 2: Update `handle_new_user()` Trigger for Google Metadata

**Files:**
- Create: `supabase/migrations/<timestamp>_update_handle_new_user_for_google.sql`

**Step 1: Write the migration**

The current `handle_new_user()` in `supabase/migrations/20260222223130_create_profiles.sql` only reads `first_name` and `last_name`. Google provides `full_name` instead. We also want to populate `avatar_url` from Google.

Create a new migration file (use `npx supabase migration new update_handle_new_user_for_google` to generate the timestamp):

```sql
-- Update handle_new_user() to support Google OAuth metadata
-- Google provides: full_name, avatar_url (not first_name/last_name)
-- Email signup provides: first_name, last_name (no avatar_url)

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, first_name, last_name, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'first_name',
      split_part(coalesce(new.raw_user_meta_data ->> 'full_name', ''), ' ', 1)
    ),
    coalesce(
      new.raw_user_meta_data ->> 'last_name',
      nullif(
        trim(
          substr(
            coalesce(new.raw_user_meta_data ->> 'full_name', ''),
            strpos(coalesce(new.raw_user_meta_data ->> 'full_name', ''), ' ') + 1
          )
        ),
        ''
      )
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$ language plpgsql security definer;
```

**Step 2: Apply migration locally**

Run: `npx supabase db push --local`

Expected: Migration applies cleanly with no errors.

**Step 3: Verify the trigger works with both metadata formats**

Test with Supabase SQL editor (http://127.0.0.1:54323):

```sql
-- Test: Google-style metadata parsing
select
  coalesce(null, split_part('John Doe', ' ', 1)) as first_name,
  coalesce(null, nullif(trim(substr('John Doe', strpos('John Doe', ' ') + 1)), '')) as last_name;
-- Expected: first_name = 'John', last_name = 'Doe'

-- Test: Single-name Google user
select
  coalesce(null, split_part('Madonna', ' ', 1)) as first_name,
  coalesce(null, nullif(trim(substr('Madonna', strpos('Madonna', ' ') + 1)), '')) as last_name;
-- Expected: first_name = 'Madonna', last_name = NULL
```

**Step 4: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(auth): update handle_new_user trigger for Google OAuth metadata"
```

---

### Task 3: Create `accept_invite_by_token()` RPC

**Files:**
- Create: `supabase/migrations/<timestamp>_add_accept_invite_by_token.sql`

**Step 1: Write the migration**

Use `npx supabase migration new add_accept_invite_by_token` to generate the file, then add:

```sql
-- RPC to accept an invite by token after OAuth sign-in.
-- Used when Google sign-in email doesn't match the invite email,
-- but we still want to track that the invite link was used.
-- The existing accept_invite_for_user() trigger handles the email-match case.

create or replace function public.accept_invite_by_token(p_token text)
returns json
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  invite_row record;
  inviter_name_val text;
  current_user_id uuid;
  current_user_email text;
  current_user_name text;
begin
  current_user_id := auth.uid();
  if current_user_id is null then
    return json_build_object('error', 'Not authenticated');
  end if;

  -- Get current user's email and name
  select email into current_user_email from auth.users where id = current_user_id;
  select coalesce(first_name, '') || ' ' || coalesce(last_name, '')
    into current_user_name
    from public.profiles where id = current_user_id;

  -- Find matching pending invite by token
  for invite_row in
    select * from public.invites
    where token = p_token
      and status = 'pending'
      and expires_at > now()
    limit 1
  loop
    -- Check if this invite was already handled by the email-match trigger
    -- (the trigger fires on profile INSERT, which happens before this RPC is called)
    -- If the invite is no longer pending, skip
    if invite_row.status != 'pending' then
      return json_build_object('already_accepted', true);
    end if;

    -- Mark invite as accepted
    update public.invites
    set status = 'accepted',
        accepted_by = current_user_id,
        accepted_at = now()
    where id = invite_row.id
      and status = 'pending';  -- double-check to avoid race conditions

    -- Get inviter name
    select coalesce(first_name, 'Someone') into inviter_name_val
    from public.profiles where id = invite_row.invited_by;

    -- Notify the inviter
    insert into public.notifications (user_id, type, title, body, action_url, metadata)
    values (
      invite_row.invited_by,
      'social',
      'Invite accepted!',
      trim(current_user_name) || ' (' || current_user_email || ') accepted your invite.',
      null,
      json_build_object('invite_id', invite_row.id, 'accepted_by', current_user_id)::jsonb
    );

    -- Log activity
    insert into public.activity_log (user_id, actor_id, category, action, description, target_type, metadata)
    values (
      current_user_id,
      current_user_id,
      'invite',
      'accepted',
      'Accepted invite from ' || inviter_name_val,
      'invite',
      json_build_object('invite_id', invite_row.id, 'invited_by', invite_row.invited_by)::jsonb
    );

    return json_build_object('accepted', true, 'invite_id', invite_row.id);
  end loop;

  -- No matching invite found
  return json_build_object('error', 'Invalid or expired invite token');
end;
$$;

-- Grant access to authenticated users
grant execute on function public.accept_invite_by_token(text) to authenticated;
```

**Step 2: Apply migration locally**

Run: `npx supabase db push --local`

Expected: Migration applies cleanly.

**Step 3: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(auth): add accept_invite_by_token RPC for OAuth invite tracking"
```

---

### Task 4: Add Google Sign-In Button to Web Auth Panel

**Files:**
- Modify: `apps/web/src/features/auth/components/auth-panel.tsx`
- Create: `apps/web/src/features/auth/components/google-sign-in-button.tsx`

**Step 1: Create the Google Sign-In button component**

Create `apps/web/src/features/auth/components/google-sign-in-button.tsx`:

```tsx
"use client";

import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { Button } from "@/components/ui/button";

const GoogleIcon = () => (
  <svg className="h-5 w-5" viewBox="0 0 24 24">
    <path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
      fill="#4285F4"
    />
    <path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      fill="#34A853"
    />
    <path
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      fill="#FBBC05"
    />
    <path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      fill="#EA4335"
    />
  </svg>
);

export function GoogleSignInButton({ inviteToken }: { inviteToken?: string }) {
  const [loading, setLoading] = useState(false);

  async function handleGoogleSignIn() {
    setLoading(true);

    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const redirectTo = new URL("/callback", window.location.origin);
    if (inviteToken) {
      redirectTo.searchParams.set("invite", inviteToken);
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: redirectTo.toString(),
      },
    });

    if (error) {
      setLoading(false);
      // Error is shown briefly before redirect, but signInWithOAuth
      // typically redirects immediately so errors are rare here
      console.error("Google sign-in error:", error.message);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      className="w-full"
      onClick={handleGoogleSignIn}
      disabled={loading}
    >
      {loading ? (
        "Redirecting..."
      ) : (
        <>
          <GoogleIcon />
          Continue with Google
        </>
      )}
    </Button>
  );
}
```

**Step 2: Add Google button + divider to auth-panel.tsx**

In `apps/web/src/features/auth/components/auth-panel.tsx`:

Add import at the top (after existing imports):

```tsx
import { GoogleSignInButton } from "./google-sign-in-button";
```

Create a reusable divider component inside the file (before the `SignUpForm` function):

```tsx
function OrDivider() {
  return (
    <div className="relative">
      <div className="absolute inset-0 flex items-center">
        <span className="w-full border-t" />
      </div>
      <div className="relative flex justify-center text-xs uppercase">
        <span className="bg-card px-2 text-muted-foreground">or</span>
      </div>
    </div>
  );
}
```

In `SignUpForm`, add the Google button + divider **above** the existing form fields. After the heading section (`<div className="space-y-2 text-center">...</div>`) and before the error display, add:

```tsx
      <GoogleSignInButton inviteToken={inviteToken} />
      <OrDivider />
```

In `SignInForm`, add the same above the email input. After the heading section and before the error display, add:

```tsx
      <GoogleSignInButton />
      <OrDivider />
```

**Step 3: Verify visually**

Run: `npm run dev:web`

Navigate to `http://localhost:3000/auth`. Verify:
- Google button appears above both sign-in and sign-up forms
- "or" divider separates Google from email form
- Button says "Continue with Google"
- Clicking it redirects (will fail without real Google credentials, but the redirect attempt confirms wiring)

**Step 4: Commit**

```bash
git add apps/web/src/features/auth/components/google-sign-in-button.tsx apps/web/src/features/auth/components/auth-panel.tsx
git commit -m "feat(web): add Google Sign-In button to auth panel"
```

---

### Task 5: Update Web Callback Route for Invite Token

**Files:**
- Modify: `apps/web/src/app/(auth)/callback/route.ts`

**Step 1: Update the callback route handler**

Replace the entire file content at `apps/web/src/app/(auth)/callback/route.ts`:

```ts
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const invite = searchParams.get("invite");
  const nextParam = searchParams.get("next") ?? "/dashboard";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/dashboard";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // If an invite token was passed through the OAuth flow, accept it
      if (invite) {
        await supabase.rpc("accept_invite_by_token", { p_token: invite });
        // Best-effort — don't block redirect on invite acceptance failure
      }

      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/auth?message=Could not authenticate`);
}
```

**Step 2: Verify the route still works**

The route should still handle normal email confirmation callbacks (code without invite param). The invite param is only added by the Google sign-in button when an invite token is present.

**Step 3: Commit**

```bash
git add apps/web/src/app/(auth)/callback/route.ts
git commit -m "feat(web): handle invite token in OAuth callback route"
```

---

### Task 6: Install and Configure Google Sign-In for Mobile

**Files:**
- Modify: `apps/mobile/app.json`
- Modify: `apps/mobile/package.json` (via npm install)
- Create: `apps/mobile/lib/google-auth.ts`

**Step 1: Install the package**

Run from repo root:

```bash
npm install @react-native-google-signin/google-signin -w apps/mobile
```

**Step 2: Add the config plugin to app.json**

Read `apps/mobile/app.json`. In the `"plugins"` array, add the Google Sign-In plugin:

```json
["@react-native-google-signin/google-signin"]
```

Add it after the existing plugins (expo-notifications, expo-image-picker).

**Step 3: Add environment variable**

Add to `apps/mobile/.env.local`:

```
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=your-google-web-client-id
```

**Step 4: Create Google auth helper module**

Create `apps/mobile/lib/google-auth.ts`:

```ts
import {
  GoogleSignin,
  isSuccessResponse,
  isNoSavedCredentialFoundResponse,
} from "@react-native-google-signin/google-signin";
import { supabase } from "@/lib/supabase";

let configured = false;

export function configureGoogleSignIn() {
  if (configured) return;
  GoogleSignin.configure({
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  });
  configured = true;
}

export async function signInWithGoogle(): Promise<{ error?: string }> {
  try {
    configureGoogleSignIn();

    await GoogleSignin.hasPlayServices();
    const response = await GoogleSignin.signIn();

    if (isNoSavedCredentialFoundResponse(response)) {
      return { error: "No Google account found. Please try again." };
    }

    if (!isSuccessResponse(response)) {
      return { error: "Google sign-in was cancelled." };
    }

    const idToken = response.data.idToken;
    if (!idToken) {
      return { error: "Failed to get ID token from Google." };
    }

    const { error } = await supabase.auth.signInWithIdToken({
      provider: "google",
      token: idToken,
    });

    if (error) {
      return { error: error.message };
    }

    return {};
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Google sign-in failed";
    return { error: message };
  }
}
```

**Step 5: Commit**

```bash
git add apps/mobile/app.json apps/mobile/lib/google-auth.ts apps/mobile/package.json package-lock.json
git commit -m "feat(mobile): install and configure Google Sign-In"
```

---

### Task 7: Add Google Sign-In Button to Mobile Sign-In Screen

**Files:**
- Modify: `apps/mobile/app/(auth)/sign-in.tsx`

**Step 1: Add Google button to sign-in screen**

In `apps/mobile/app/(auth)/sign-in.tsx`:

Add import at the top:

```tsx
import { signInWithGoogle } from "@/lib/google-auth";
```

Add a handler function inside `SignInScreen` (after `handleSignIn`):

```tsx
  async function handleGoogleSignIn() {
    setError(null);
    setLoading(true);
    const { error } = await signInWithGoogle();
    setLoading(false);
    if (error) {
      setError(error);
    }
    // AuthProvider will detect session change via onAuthStateChange
  }
```

In the JSX, add the Google button + divider **after** the header section (`<View className="items-center gap-2">...</View>`) and **before** the error display. Inside the `<View className="gap-6">` container:

```tsx
          {/* Google Sign-In */}
          <Button variant="outline" onPress={handleGoogleSignIn} disabled={loading}>
            Continue with Google
          </Button>

          <View className="flex-row items-center gap-3">
            <View className="flex-1 border-t border-border" />
            <Text className="text-xs uppercase text-muted-foreground">or</Text>
            <View className="flex-1 border-t border-border" />
          </View>
```

**Step 2: Commit**

```bash
git add apps/mobile/app/(auth)/sign-in.tsx
git commit -m "feat(mobile): add Google Sign-In button to sign-in screen"
```

---

### Task 8: Add Google Sign-In Button to Mobile Sign-Up Screen

**Files:**
- Modify: `apps/mobile/app/(auth)/sign-up.tsx`

**Step 1: Add Google button to sign-up screen**

In `apps/mobile/app/(auth)/sign-up.tsx`:

Add import at the top:

```tsx
import { signInWithGoogle } from "@/lib/google-auth";
import { supabase } from "@/lib/supabase";
```

Note: `supabase` may already be imported. Only add it if not present.

Add a handler function inside `SignUpScreen` (after `handleSignUp`):

```tsx
  async function handleGoogleSignUp() {
    setError(null);
    setLoading(true);
    const { error } = await signInWithGoogle();
    if (error) {
      setLoading(false);
      setError(error);
      return;
    }
    // If there's an invite token, accept it after sign-in
    if (invite) {
      await supabase.rpc("accept_invite_by_token", { p_token: invite });
      // Best-effort — don't block on failure
    }
    setLoading(false);
    // AuthProvider will detect session change via onAuthStateChange
  }
```

In the JSX, add the Google button + divider **after** the invite banner (if present) and **before** the error display. Inside the `<View className="gap-6">` container, after the header and invite banner:

```tsx
          {/* Google Sign-In */}
          <Button variant="outline" onPress={handleGoogleSignUp} disabled={loading}>
            Continue with Google
          </Button>

          <View className="flex-row items-center gap-3">
            <View className="flex-1 border-t border-border" />
            <Text className="text-xs uppercase text-muted-foreground">or</Text>
            <View className="flex-1 border-t border-border" />
          </View>
```

**Step 2: Commit**

```bash
git add apps/mobile/app/(auth)/sign-up.tsx
git commit -m "feat(mobile): add Google Sign-In button to sign-up screen"
```

---

### Task 9: Update CLAUDE.md Documentation

**Files:**
- Modify: `CLAUDE.md` (root)
- Modify: `apps/web/src/features/auth/CLAUDE.md`
- Modify: `apps/web/src/app/(auth)/CLAUDE.md`
- Modify: `apps/mobile/CLAUDE.md`

**Step 1: Update root CLAUDE.md**

In the root `CLAUDE.md`, add to the Environment Variables table:

| `GOOGLE_CLIENT_ID` | Root `.env` | Google OAuth client ID for Supabase |
| `GOOGLE_CLIENT_SECRET` | Root `.env` | Google OAuth client secret for Supabase |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | `apps/mobile/.env.local` | Google web client ID for mobile native sign-in |

**Step 2: Update auth feature CLAUDE.md**

In `apps/web/src/features/auth/CLAUDE.md`, add to the Patterns section:

```
- Google sign-in uses `signInWithOAuth` (client-side) since it triggers a browser redirect — not a server action
- `google-sign-in-button.tsx` creates its own browser Supabase client for the OAuth redirect
- OAuth callback at `/callback` handles both email confirmation codes and Google OAuth codes
- Invite tokens are passed through the OAuth flow via `redirectTo` URL params
```

**Step 3: Update auth routes CLAUDE.md**

In `apps/web/src/app/(auth)/CLAUDE.md`, add to Patterns:

```
- `/callback` route handles both email PKCE and OAuth code exchange. If an `invite` query param is present, it calls `accept_invite_by_token` RPC after session exchange.
```

**Step 4: Update mobile CLAUDE.md**

In `apps/mobile/CLAUDE.md`, add an Auth section note:

```
## Google Sign-In

- Uses `@react-native-google-signin/google-signin` for native account picker
- Configuration in `lib/google-auth.ts` — call `signInWithGoogle()` from auth screens
- Requires `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` env var
- Uses `signInWithIdToken` (not `signInWithOAuth`) — no browser redirect
- `skip_nonce_check = true` in Supabase config is required for this flow
- Won't work in Expo Go — requires a development build (native module)
```

**Step 5: Commit**

```bash
git add CLAUDE.md apps/web/src/features/auth/CLAUDE.md apps/web/src/app/(auth)/CLAUDE.md apps/mobile/CLAUDE.md
git commit -m "docs: update CLAUDE.md files with Google Sign-In context"
```

---

### Task 10: Manual Testing Checklist

This task is not code — it's a verification checklist to run through after all code is in place. Requires real Google OAuth credentials configured in Google Cloud Console.

**Prerequisites:**
1. Create Google Cloud project and OAuth credentials (Web + iOS + Android)
2. Set real values in `.env` for `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
3. Set real value in `apps/mobile/.env.local` for `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
4. Restart Supabase: `npx supabase stop && npx supabase start`
5. Restart web dev server: `npm run dev:web`

**Web test cases:**
- [ ] Click "Continue with Google" on sign-up tab → redirects to Google → creates account → lands on dashboard
- [ ] Verify profile has first_name, last_name, avatar_url populated from Google
- [ ] Sign out, click "Continue with Google" on sign-in tab → signs back in
- [ ] Create a new email/password account with same email → sign in with Google → accounts auto-link
- [ ] Click "Continue with Google" from invite link → invite marked as accepted

**Mobile test cases (requires development build):**
- [ ] Tap "Continue with Google" on sign-in screen → native Google sheet → signs in
- [ ] Tap "Continue with Google" on sign-up screen → creates account
- [ ] Verify AuthProvider detects session change and navigates to app
- [ ] Test with invite params → invite accepted after sign-in
