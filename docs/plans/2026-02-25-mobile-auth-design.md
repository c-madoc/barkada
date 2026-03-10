# Mobile App Auth & Landing Page Design

**Date:** 2026-02-25
**Status:** Approved

## Overview

Set up the Expo mobile app with a landing page, sign-in, sign-up, forgot password, verify email, and reset password screens. Uses Expo Router for file-based routing, NativeWind v4 for styling (matching the web app's design tokens), and Supabase JS + AsyncStorage for auth.

## Decisions

- **Landing page:** Minimal splash-style (centered logo, tagline, two CTAs)
- **Auth screens:** Separate dedicated screens (not tabbed)
- **Styling:** NativeWind v4 (Tailwind for React Native)
- **Auth:** Supabase JS client with AsyncStorage session persistence
- **Navigation:** Expo Router with route groups

## Routing Structure

```
apps/mobile/app/
├── _layout.tsx              # Root layout (providers: auth, theme, fonts)
├── index.tsx                # Landing page (splash-style)
├── (auth)/
│   ├── _layout.tsx          # Auth layout (centered, keyboard-aware)
│   ├── sign-in.tsx          # Sign in form
│   ├── sign-up.tsx          # Sign up form
│   ├── forgot-password.tsx  # Request password reset
│   └── verify-email.tsx     # Check your email screen
└── (app)/
    ├── _layout.tsx          # Authenticated layout (future)
    └── index.tsx            # Dashboard placeholder (future)
```

## Key Files Outside `app/`

```
apps/mobile/
├── lib/
│   └── supabase.ts          # Supabase client init (AsyncStorage)
├── providers/
│   └── auth-provider.tsx     # Auth context (session, user, loading)
├── components/
│   └── ui/
│       ├── button.tsx        # Button with variants (primary, outline, ghost)
│       └── input.tsx         # Text input with label and error state
└── global.css                # NativeWind theme tokens
```

## Screens

### Landing (`index.tsx`)
- Centered vertically: app name + tagline
- "Get Started" button (primary/filled)
- "Sign In" button (outline)
- Redirects to `(app)/` if already authenticated

### Sign In (`(auth)/sign-in.tsx`)
- Email + password fields
- "Sign In" button (full width, primary)
- "Forgot password?" link
- "Don't have an account? Sign up" link at bottom

### Sign Up (`(auth)/sign-up.tsx`)
- First name + last name (side by side)
- Email + password fields
- Terms checkbox (required)
- "Sign Up" button (full width, primary)
- "Already have an account? Sign in" link

### Forgot Password (`(auth)/forgot-password.tsx`)
- Email field
- "Send Reset Link" button
- Success message after submission
- "Back to sign in" link

### Verify Email (`(auth)/verify-email.tsx`)
- Mail icon + "Check your email" heading
- Instructional text
- "Resend verification email" button
- "Sign out" button

## Auth Flow

1. **Supabase client** created with `@supabase/supabase-js` using AsyncStorage adapter
2. **AuthProvider** wraps entire app, manages session state via `onAuthStateChange`
3. **Root layout** guards routes:
   - Unauthenticated users on `(app)/*` → redirect to landing
   - Authenticated users on landing/auth → redirect to `(app)/`
4. **Deep linking** for password reset emails handled via Expo Linking

## Styling

- NativeWind v4 with CSS custom properties matching web app's neutral palette
- Dark mode via system preference (NativeWind `darkMode: 'class'`)
- Screen padding: `px-6`
- Form spacing: `gap-4` between fields
- Button variants: primary (dark fill), outline (bordered), ghost (text-only)
- Error messages: red text below fields
- Success messages: muted background with text

## Not Included

- Dashboard/app screens (placeholder only)
- Social auth (Google, Apple)
- Profile/avatar functionality
- Onboarding flow
- Push notifications
