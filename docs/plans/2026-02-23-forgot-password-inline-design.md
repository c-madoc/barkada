# Forgot Password Inline Slide Animation

## Summary

Move the forgot password flow into the existing AuthPanel component on `/auth`. When clicking "Forgot your password?" from the sign-in form, the content slides up to reveal the password reset request form — no page navigation.

## State Management

Replace `isSignIn: boolean` with a three-value state: `"signin" | "signup" | "forgot"`. Existing sign-in/sign-up toggle and overlay logic derives from this state. Clicking "Forgot your password?" sets state to `"forgot"`.

## Animation

- **Enter forgot mode (from sign-in):** Sign-in form slides up + fades out (`translateY(-100%) + opacity 0`). Forgot password form slides up into view from below (`translateY(0) + opacity 1`). 500ms ease-in-out, matching existing transitions.
- **Return to sign-in:** Reverse animation — forgot form slides down, sign-in slides back in.
- **No new libraries.** Pure CSS transitions via Tailwind classes + inline styles.

## Forgot Password Form (inline)

Embedded in AuthPanel's right-side content area:
- Email input field
- Submit button ("Send reset link" / "Sending...")
- "Back to sign in" text link (triggers slide back)
- Reuses existing `requestPasswordReset` server action

## Success + Auto-Return

On successful submission: show "Check your email for a reset link" message. After ~3 seconds, auto-slide back to sign-in form.

## Desktop Behavior

Overlay panel stays in position (covering left sign-up side). Only the right-side content transitions between sign-in and forgot password states.

## Mobile Behavior

Forgot password form replaces sign-in form in the top section with the same slide-up animation. Bottom branded panel stays static.

## Existing Routes

`/forgot-password` page remains for direct links/bookmarks. The in-panel version is the primary UX path.

## Files Changed

- `src/features/auth/components/auth-panel.tsx` — Add forgot state, inline form, animations
