# Sidebar Redesign

## Problem

The dashboard has an empty top header bar (only contains the sidebar toggle), the sidebar collapses fully off-screen, and the footer is a plain sign-out button. The navigation has an unnecessary "Navigation" group label. No theme toggle exists.

## Decisions

- **Approach:** Refactor within existing ShadCN sidebar primitives (no custom sidebar rebuild)
- **Collapse mode:** `collapsible="icon"` — collapses to 3rem wide showing only icons, not fully off-screen
- **Toggle location:** Bottom of sidebar, above user menu
- **User menu:** Avatar + full name, opens DropdownMenu with Settings, Theme (3-way), Sign Out
- **Theme:** `next-themes` with `attribute="class"`, 3-way (Light / Dark / System)

## Layout Changes

Remove the top `<header>` bar from `(dashboard)/layout.tsx`. The sidebar handles its own toggle internally. Fetch user profile server-side in the layout and pass to `AppSidebar`.

## Sidebar Structure

### Expanded (16rem)

| Section | Content |
|---------|---------|
| Header | "P" icon + "Procraft" text |
| Content | Nav items directly (no group label) — Dashboard, etc. |
| Footer top | Collapse toggle button (ChevronsLeft icon) |
| Footer bottom | User button: avatar + full name |

### Collapsed (3rem, icon-only)

| Section | Content |
|---------|---------|
| Header | "P" icon only |
| Content | Nav icons only (tooltips on hover) |
| Footer top | Expand toggle (ChevronsRight icon) |
| Footer bottom | Avatar only |

## User Menu Popover

DropdownMenu anchored to user button:

1. **Header:** Name (bold) + email (muted)
2. **Settings** — link to `/settings`
3. **Theme** — sub-menu with radio items: Light, Dark, System
4. **Separator**
5. **Sign out** — calls `signOut()` server action

## Theme Implementation

- Install `next-themes`
- Add `ThemeProvider` in root layout with `attribute="class"`
- Theme sub-menu uses `useTheme()` from `next-themes`
- Existing `globals.css` dark mode vars (`.dark` class) work unchanged

## Files Changed

- `src/app/(dashboard)/layout.tsx` — remove header, fetch profile, pass to sidebar
- `src/components/app-sidebar.tsx` — full rewrite: icon collapse mode, new structure, user menu
- `src/app/layout.tsx` — wrap with ThemeProvider
- New: ShadCN `dropdown-menu` component (if not already added)
- New: `next-themes` dependency
