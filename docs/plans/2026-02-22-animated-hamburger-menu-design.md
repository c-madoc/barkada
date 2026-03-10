# Animated Hamburger-to-X Mobile Menu

**Date:** 2026-02-22
**Status:** Approved

## Goal

Replace the current PanelLeft icon in the mobile header with an animated 3-line hamburger that morphs into an X when the navigation drawer opens. The icon stays in the same position (top-right of sticky header) throughout, visually bridging the closed and open states.

## Current State

- `MobileHeader` — sticky bar with page title (left) and `SidebarTrigger` (PanelLeft icon, right), `z-40`
- `AppSidebar` (mobile) — renders `Sheet side="top"` with `h-dvh`, `z-50`
- `MobileNav` — inside the Sheet, has its own X close button in the user info header
- Hamburger and X are two separate elements in separate DOM layers

## Design

### New Component: `HamburgerButton`

File: `src/components/hamburger-button.tsx`

- Client component reading `openMobile` from `useSidebar()`
- Renders `<button>` with 3 `<span>` bars, absolutely positioned
- CSS transitions on `transform` and `opacity` (~300ms ease-in-out)
- Calls `toggleSidebar()` on click
- Touch target: `size-10` (40px)

### Animation: Classic Rotate

| Bar | Closed | Open |
|-----|--------|------|
| Top | `translateY(0) rotate(0)` | `translateY(center) rotate(45deg)` |
| Middle | `opacity: 1` | `opacity: 0` |
| Bottom | `translateY(0) rotate(0)` | `translateY(center) rotate(-45deg)` |

Bar dimensions: `w-5 h-0.5` (20px × 2px), `bg-current`, ~6px spacing. Transition: 300ms.

### Z-Index Strategy

- `MobileHeader`: bumped from `z-40` to `z-[60]`
- Sheet overlay + content: stays `z-50`
- Header visually sits above the drawer at all times
- Drawer content gets `pt-14` to start below header

### Files Changed

1. `src/components/hamburger-button.tsx` — new animated button component
2. `src/components/mobile-header.tsx` — replace `SidebarTrigger` with `HamburgerButton`
3. `src/components/mobile-nav.tsx` — remove X close button, add `pt-14` top padding
4. `src/components/app-sidebar.tsx` — minor Sheet adjustments if needed

### Interaction Flow

1. User sees sticky header with hamburger (3 lines) on right
2. Tap → `toggleSidebar()` → `openMobile = true`
3. Bars animate to X (300ms CSS), Sheet slides down (500ms)
4. Header (z-60) stays above Sheet overlay — X always visible
5. Tap X → `toggleSidebar()` → `openMobile = false`
6. X animates to hamburger, Sheet slides up
