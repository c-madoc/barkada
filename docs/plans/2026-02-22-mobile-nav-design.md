# Mobile Nav Design

**Date:** 2026-02-22
**Approach:** Separate MobileNav component rendered inside existing ShadCN Sheet

## Problem

On mobile, ShadCN's `Sidebar` wraps the same desktop `AppSidebar` content in a Sheet drawer. This causes:
1. Desktop layout (icon column alignment, collapse toggle) looks awkward in a mobile drawer
2. The user DropdownMenu (settings/theme/sign-out) clips and is buggy inside the Sheet

## Solution

Create `src/components/mobile-nav.tsx` — a flat, touch-friendly nav that replaces the desktop sidebar content on mobile.

`AppSidebar` checks `useSidebar().isMobile` and renders `<MobileNav>` instead of desktop sidebar children when on mobile. The ShadCN `Sidebar` component still handles the Sheet wrapper.

## Layout

```
┌──────────────────────────────┐
│  [avatar]                    │
│  John Doe                    │
│  john@example.com            │
├──────────────────────────────┤
│                              │
│  ■ Dashboard                 │
│  ■ Settings                  │
│                              │
├──────────────────────────────┤
│  ☉ Light  ☽ Dark  ○ System  │
├──────────────────────────────┤
│  Sign out                    │
└──────────────────────────────┘
```

## Key Decisions

- **No DropdownMenu on mobile** — everything is flat, no nesting
- **Auto-close on nav tap** — nav links call `setOpenMobile(false)` to close the drawer
- **Shared nav items** — extracted to a shared array so desktop and mobile stay in sync
- **Touch targets** — all nav items `h-12` with `text-base` for comfortable tapping
- **Theme toggle inline** — same segmented control from desktop, rendered directly
- **Sign out at bottom** — standalone button with destructive styling
- **No collapse toggle** — hidden on mobile (Sheet handles open/close)

## Files

- **Create:** `src/components/mobile-nav.tsx`
- **Modify:** `src/components/app-sidebar.tsx` (extract navItems, add isMobile branch)
