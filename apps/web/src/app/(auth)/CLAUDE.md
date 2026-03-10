# Auth Routes

## Purpose
Single `/auth` page with animated sliding panel for sign-up and sign-in, plus OAuth callback handler. Centered wide layout via route group layout.

## Relationships
- **Depends on:** `features/auth/components/auth-panel.tsx` for the animated auth UI, `features/auth/actions.ts` for server actions, `lib/supabase/server.ts` for callback route
- **Depended on by:** Nothing — these are leaf routes

## Decisions
- "Single /auth page with client-side panel switching" — Both sign-up and sign-in live on one page. A sliding overlay panel animates between them. No page navigation needed.
- "Pages are thin wrappers around feature components" — Business logic and UI live in `features/auth/`, pages just compose them.
- "Error/success messages via URL searchParams" — Server actions redirect with `?message=` parameter rather than using client state, keeping everything server-rendered.

## Patterns
- Auth page reads `searchParams.message` to display status messages from redirects
- `auth-panel.tsx` manages both forms and the animated overlay via React state (`isSignIn`)
- Desktop (md+): two-column layout with sliding overlay; Mobile: stacked with bottom panel
- Callback route is a Route Handler (GET), not a page — it needs to call `exchangeCodeForSession` server-side and redirect
- Verify-email page server-checks verification status — if already verified, redirects to `/dashboard`; if not logged in, redirects to `/auth`
- Invite page (`/invite/[token]`) validates the token via `validate_invite_token` RPC, then links to `/auth?mode=signup&invite=TOKEN&email=EMAIL` to pre-fill sign-up
- `/callback` route handles both email PKCE and OAuth code exchange. If an `invite` query param is present, it calls `accept_invite_by_token` RPC after session exchange.

## Gotchas
- Callback must stay a Route Handler (`route.ts`), not a page — it needs to call `exchangeCodeForSession` server-side and redirect
- Authenticated users are already redirected away from `/auth` by `proxy.ts` — don't add redundant auth checks in pages
- The old `/login` and `/signup` routes no longer exist — all references point to `/auth`
- `/reset-password` is an exception in `proxy.ts` — authenticated users must reach it (they just got a session from the PKCE callback)
- `/forgot-password` redirects authenticated users to `/dashboard` (use settings password change instead)
- `/verify-email` is an exception in `proxy.ts` — authenticated but unverified users must reach it (similar to `/reset-password`)
- `/invite/[token]` is not matched by proxy redirect rules (path starts with `/invite`, not `/auth`) — page handles its own auth redirect for logged-in users
- `/auth/verify-mfa` is an exception in `proxy.ts` — authenticated users at AAL1 must reach it to complete MFA verification before accessing dashboard
