# Google Sign-In Design

## Overview

Add Google Sign-In to both web (Next.js) and mobile (Expo) apps using Supabase's native OAuth provider with automatic identity linking.

## Key Decisions

- **Auto-link accounts by email**: One email = one account, regardless of sign-in method. Supabase's automatic linking handles this.
- **Google button above email form**: "Continue with Google" button with "or" divider, shown on both sign-in and sign-up tabs.
- **Auto-populate avatar**: Set `avatar_url` from Google profile picture on first sign-up.
- **Native mobile sign-in**: Use `@react-native-google-signin/google-signin` for the native account picker (not browser-based).
- **Invite tracking through OAuth**: Pass invite token through OAuth redirect so invites are accepted even when Google email differs from invite email.
- **Email confirmations**: Off in dev (`enable_confirmations = false`), on in prod. Required for safe automatic identity linking.

## Account Linking Scenarios

| Scenario | Behavior |
|----------|----------|
| New user signs in with Google | Account created, profile auto-populated (name + avatar) via `handle_new_user()` trigger |
| Existing email user signs in with Google | Google identity linked to existing account. One account, two sign-in methods. |
| Google-only user tries email sign-in | No password exists. Use "Forgot password?" to set one, then both methods work. |
| Google sign-in during invite flow (emails match) | Account created/linked, invite auto-accepted by existing DB trigger |
| Google sign-in during invite flow (emails differ) | Account created with Google email. Invite accepted via `accept_invite_by_token()` RPC called from callback. |

## Changes Required

### 1. Supabase Config (`supabase/config.toml`)

Enable the Google provider:

```toml
[auth.external.google]
enabled = true
client_id = "env(GOOGLE_CLIENT_ID)"
secret = "env(GOOGLE_CLIENT_SECRET)"
```

### 2. Database Migration — Update `handle_new_user()` Trigger

Current trigger extracts `first_name` and `last_name` from `raw_user_meta_data`. Google provides `full_name` instead. Update to handle both formats + populate avatar:

```sql
INSERT INTO profiles (id, first_name, last_name, avatar_url)
VALUES (
  new.id,
  COALESCE(
    new.raw_user_meta_data->>'first_name',
    split_part(new.raw_user_meta_data->>'full_name', ' ', 1)
  ),
  COALESCE(
    new.raw_user_meta_data->>'last_name',
    nullif(substr(new.raw_user_meta_data->>'full_name',
      strpos(new.raw_user_meta_data->>'full_name', ' ') + 1), '')
  ),
  new.raw_user_meta_data->>'avatar_url'
);
```

### 3. Database Migration — `accept_invite_by_token()` RPC

New function for accepting invites by token (for OAuth flows where email may not match):

- Takes `p_token text` parameter
- Uses `auth.uid()` to get the authenticated user
- Finds matching pending, non-expired invite by token
- Marks as accepted with `accepted_by = auth.uid()`
- Sends notification to inviter
- Logs activity
- Mirrors the logic in `accept_invite_for_user()` but matches on token instead of email

Called from the callback route after OAuth completes when an invite token is present.

### 4. Web — Auth UI (`apps/web/src/features/auth/components/auth-panel.tsx`)

- Add "Continue with Google" button with Google icon above both sign-in and sign-up forms
- Add "or" horizontal divider between Google button and email form
- Google button calls `supabase.auth.signInWithOAuth()` client-side (needs browser redirect)
- When invite token is present, include it in the redirect URL:
  ```ts
  supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${origin}/callback?invite=TOKEN`
    }
  })
  ```

### 5. Web — Callback Route (`apps/web/src/app/(auth)/callback/route.ts`)

After `exchangeCodeForSession()`, check for `invite` query param. If present:
1. Create a Supabase client with the new session
2. Call `accept_invite_by_token(invite)` RPC
3. Continue with redirect to `/dashboard`

### 6. Mobile — Install Package

```bash
npm install @react-native-google-signin/google-signin -w apps/mobile
```

Add config plugin to `app.json` / `app.config.ts`.

### 7. Mobile — Auth Screens (`apps/mobile/app/(auth)/sign-in.tsx`, `sign-up.tsx`)

- Add "Continue with Google" button above email form on both screens
- Add "or" divider
- On press:
  1. Call `GoogleSignin.signIn()` for native account picker
  2. Get ID token from response
  3. Call `supabase.auth.signInWithIdToken({ provider: 'google', token: idToken })`
  4. If invite token in context, call `accept_invite_by_token()` RPC
  5. `AuthProvider` picks up session via `onAuthStateChange`

### 8. Mobile — Google Sign-In Configuration

- Configure `GoogleSignin.configure({ webClientId: EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID })` in app initialization
- Web Client ID is needed for Supabase to validate the ID token server-side

### 9. Environment Variables

| Variable | Location | Purpose |
|----------|----------|---------|
| `GOOGLE_CLIENT_ID` | Root `.env` | Web client ID for Supabase config |
| `GOOGLE_CLIENT_SECRET` | Root `.env` | Web client secret for Supabase config |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | `apps/mobile/.env.local` | Web client ID for native Google Sign-In token validation |

## Edge Cases

| Edge case | Handling |
|-----------|----------|
| User cancels Google sign-in | Show error toast, return to auth screen |
| Google email matches unverified email account | Supabase removes unconfirmed identity, links Google (safe in prod with confirmations on) |
| Google sign-in with invite, emails don't match | Account created with Google email, invite accepted via token-based RPC |
| Google-only user tries email sign-in | "Invalid login credentials" — use "Forgot password?" to set a password |
| Google Play Services unavailable (mobile) | Show error message, suggest email sign-in |

## NOT Building (YAGNI)

- No account unlinking UI
- No "link your Google account" settings page
- No other OAuth providers (Apple, GitHub — can add later with same pattern)
- No custom consent screen beyond basic profile
