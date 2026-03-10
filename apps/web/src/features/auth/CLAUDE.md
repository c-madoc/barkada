# Auth Feature

## Purpose
Auth business logic — server actions for sign-in/sign-up/sign-out and client form components that call them.

## Relationships
- **Depends on:** `lib/supabase/server.ts` for server-side Supabase client
- **Depended on by:** `(auth)` route group pages import form components, `components/app-sidebar.tsx` calls `signOut()`

## Decisions
- "Server actions over API routes" — Auth uses `"use server"` actions with `formData` parameter, not `/api/` routes. Keeps form submission simple and avoids a client-side fetch layer.
- "Components own their form markup" — `LoginForm` and `SignupForm` are full card-based forms, not reusable primitives. Pages just render them.
- "Error returns, success redirects" — Actions return `{ error }` on failure (rendered client-side via `useActionState`) but `redirect()` on success. No success return value.

## Patterns
- Actions take `FormData`, extract fields with `formData.get()`, and call Supabase auth methods
- `signUp` passes `first_name`/`last_name` via `options.data` (stored in `auth.users.raw_user_meta_data`, copied to `profiles` table by database trigger)
- All actions call `revalidatePath("/", "layout")` before redirecting to bust the full cache
- Form components use React 19 `useActionState` for pending state and error display
- `requestPasswordReset` always returns the same success message regardless of whether the email exists — prevents email enumeration
- `resetPassword` follows the same validation as `updatePassword` in settings (8-char min, confirm match) but redirects to `/dashboard` on success
- Password reset uses PKCE flow: Supabase email → `/callback?next=/reset-password` → session exchange → `/reset-password` page

## Roles

- `roles.ts` — Authorization helpers: `getUserRole()`, `requireAdmin()`, `isAdmin()`
- `view-as.ts` — "View as" toggle for admins: cookie-based, per-session, doesn't affect real permissions
- Role stored as `text` column on `profiles` table (values: `'admin'`, `'user'`)
- First user auto-assigned `'admin'` by database trigger
- Three-layer authorization: database RLS, server layout redirect, UI conditional rendering

## MFA Integration
- `signIn` action checks AAL after password auth — redirects to `/auth/verify-mfa` if user has MFA enrolled (AAL1 with nextLevel AAL2)
- MFA business logic lives in `features/mfa/actions.ts`, not here — auth only handles the redirect
- `proxy.ts` allows `/auth/verify-mfa` for authenticated users (same exception pattern as `/reset-password` and `/verify-email`)

## Gotchas
- Must use `getUser()` not `getSession()` for auth checks — `getSession()` reads from the JWT without server validation
- Cookie operations must use `getAll()`/`setAll()` only — individual `get`/`set`/`remove` are not supported by the Supabase SSR package
- `getEffectiveRole()` respects the view-as cookie — use for UI/routing decisions
- `getUserRole()` returns the real role — use for permission checks in server actions
- Never use view-as role for actual authorization, only for UI preview

## Google Sign-In

- Google sign-in uses `signInWithOAuth` (client-side) since it triggers a browser redirect — not a server action
- `google-sign-in-button.tsx` creates its own browser Supabase client for the OAuth redirect
- OAuth callback at `/callback` handles both email confirmation codes and Google OAuth codes
- Invite tokens are passed through the OAuth flow via `redirectTo` URL params
- Supabase automatic identity linking handles account merging by email
