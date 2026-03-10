# Auth Page Redesign — Animated Sliding Panel

## Problem

The current sign-up and sign-in pages are plain ShadCN Card forms centered on screen. The sign-in form feels narrow and boring. We want a more visually engaging auth experience.

## Solution

Replace the separate `/login` and `/signup` pages with a single `/auth` page featuring an animated two-panel layout. One panel holds the form, the other is a branded overlay with a CTA to switch. Clicking the switch button slides the overlay panel to the opposite side, revealing the other form.

## Routing Changes

- **New:** `/auth` — single page, client-side panel switching
- **Removed:** `/login` and `/signup` pages
- **Proxy:** Update redirect targets from `/login` to `/auth`
- **Actions:** `signUp` redirects to `/auth?message=...` instead of `/login?message=...`

## Desktop Layout (md+)

Wide container (`max-w-4xl`, ~896px), rounded corners, shadow, `overflow-hidden`. Two equal 50/50 columns:

- **Default state (Sign Up mode):** Sign-up form on the left, branded overlay on the right
- **Sign In mode:** Overlay slides left, sign-in form revealed on the right

Overlay panel:
- `primary` background with white text
- App name/logo, welcoming headline, short tagline, ghost button to switch
- Headlines: "Welcome Back!" (when sign-up is active) / "Hello, Friend!" (when sign-in is active)

## Mobile Layout (below md)

Single column, full-width. Form on top, branded panel below. Panel slides vertically (up/down) instead of horizontally when switching.

## Forms

**Sign Up:** First Name + Last Name (side-by-side on sm+), Email, Password, Terms checkbox (required), Create Account button.

**Sign In:** Email, Password, Sign In button.

Both use existing `useActionState` + server actions pattern. Error messages as red banners above form fields.

## Terms Checkbox

- Required on sign-up only
- Label: "I agree to the Terms of Service and Privacy Policy"
- "Terms of Service" and "Privacy Policy" are links (target pages TBD, can be placeholder hrefs for now)
- Uses ShadCN Checkbox component (needs to be added)

## Animation

- CSS `transition-transform duration-500 ease-in-out` on overlay
- Desktop: `translate-x-0` / `-translate-x-full` / `translate-x-full`
- Mobile: `translate-y-0` / `-translate-y-full`
- Form content fades with `opacity` transition as overlay passes

## Success Messages

Page reads `searchParams.message` and displays banner above the active form (same as current login page behavior).

## Files Affected

- **New:** `src/app/(auth)/auth/page.tsx` — thin wrapper page
- **New:** `src/features/auth/components/auth-panel.tsx` — main animated component
- **New:** `src/components/ui/checkbox.tsx` — ShadCN Checkbox
- **Modified:** `src/lib/supabase/proxy.ts` — update redirect targets
- **Modified:** `src/features/auth/actions.ts` — update signUp redirect
- **Removed:** `src/app/(auth)/login/page.tsx`
- **Removed:** `src/app/(auth)/signup/page.tsx`
- **Removed:** `src/features/auth/components/login-form.tsx`
- **Removed:** `src/features/auth/components/signup-form.tsx`
