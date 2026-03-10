# Mobile UI Design

**Date:** 2026-02-22
**Approach:** Component-level surgical fixes (no new abstractions)
**Target:** Phone-first (< 640px), full polish + testing patterns

## Summary

The app has strong mobile foundations via ShadCN (sidebar auto-converts to drawer, auth forms are centered). This work addresses the gaps: missing sidebar trigger on mobile, tight padding, non-stacking layouts, and missing mobile dev guidelines.

## 1. Mobile Dashboard Header

A sticky header bar visible only on mobile (`md:hidden`) in the dashboard layout.

**Layout:** Left-aligned classic
- Hamburger icon (left) — uses ShadCN `SidebarTrigger` to open existing drawer
- Page title (left-of-center, next to hamburger)
- Right slot for user avatar or page-level actions

**Implementation:**
- Added directly in `src/app/(dashboard)/layout.tsx`
- Classes: `sticky top-0 z-40 flex items-center h-12 px-4 border-b bg-background md:hidden`
- Uses existing `SidebarTrigger` from ShadCN — no new dependencies

## 2. Component-Level Fixes

| Fix | File | Change |
|-----|------|--------|
| Dashboard padding | `(dashboard)/layout.tsx` | `p-6` → `p-4 md:p-6` |
| Signup form stacking | `(auth)/signup/page.tsx` | `grid-cols-2` → `grid-cols-1 sm:grid-cols-2` |
| Marketing hero buttons | `(marketing)/page.tsx` | Add `flex-col sm:flex-row` for button stacking |
| Touch targets | Various | Ensure min 44px (`h-10 min-w-[44px]`) on tappable elements |

## 3. Viewport Metadata

Add proper viewport metadata export in root layout (`src/app/layout.tsx`) to ensure mobile scaling:
```ts
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}
```

## 4. Documentation Updates

**`src/app/CLAUDE.md`:**
- Mobile header pattern for dashboard pages
- Responsive padding convention: `p-4 md:p-6`

**`src/components/CLAUDE.md`:**
- Touch target minimum: 44px on interactive elements
- Mobile-first class ordering: mobile default → `sm:` → `md:` → `lg:`

**Root `CLAUDE.md`:**
- Mobile section with key conventions and breakpoints

## 5. Testing Patterns

Document in CLAUDE.md:
- Use browser DevTools responsive mode (Ctrl+Shift+M in Chrome)
- Key test breakpoints: 320px (small phone), 375px (iPhone SE), 390px (iPhone 14), 768px (tablet/sidebar switch)

## Decisions

- **No new layout abstractions** — ShadCN + Tailwind responsive utilities are sufficient
- **No bottom nav** — top header is simpler and matches the sidebar-drawer pattern
- **No design tokens** — Tailwind v4 breakpoint system handles everything
- **Phone-first** — all styles default to mobile, progressively enhanced with `sm:`/`md:`/`lg:`
