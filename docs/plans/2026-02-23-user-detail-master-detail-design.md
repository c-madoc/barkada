# User Detail Master-Detail Layout Design

## Problem

The admin user management page currently shows user details in a right-side Sheet overlay that covers the page content. This disconnects the user list from the detail view — you can't see both simultaneously.

## Solution

Replace the Sheet overlay with an **inline master-detail split layout** on desktop and a **bottom sheet drawer** on mobile.

## Desktop Behavior (md+)

- **Default (no user selected):** Table takes full width, all columns visible (name, role, status, last seen, joined, actions) with existing responsive breakpoints.
- **User selected:** Page splits into a flex row — table 40% left, detail panel 60% right.
- **Table in compact mode:** Only name/avatar and actions columns visible. Role, status, last seen, joined columns are hidden.
- **Selected row highlight:** Subtle `bg-muted` background on the active row.
- **Transition:** `transition-all duration-300` on the table container for smooth width change. Detail panel slides in from the right.
- **Detail panel:** Rendered as a `div` with `border-l`, `sticky top-0`, `overflow-y-auto`, `h-[calc(100vh-offset)]`. Same content as current Sheet internals.

## Mobile Behavior (<md)

- **Trigger:** Tapping a table row opens a Drawer (ShadCN Drawer / Vaul).
- **Drawer:** Slides up from the bottom, ~85vh height, swipe-down to dismiss.
- **X button:** Explicit close button in the drawer header.
- **No split layout:** Table stays full-width behind the drawer.

## Component Changes

### `UserTable` (user-table.tsx)

- Add `panelOpen` derived state (`!!selectedUserId`).
- Replace `<Sheet>` with:
  - Desktop: inline `<div>` rendered next to the table in a flex row.
  - Mobile: `<Drawer>` from ShadCN.
- Use `useMediaQuery` or Tailwind responsive classes to switch between desktop/mobile rendering.
- Column visibility controlled by `panelOpen` — hide role, status, last seen, joined columns when true.
- Selected row gets `bg-muted` class.

### `UserDetailPanel` (user-detail-panel.tsx)

- Remove Sheet/SheetContent wrapper.
- Export the panel content as a standalone component.
- Parent (`UserTable`) wraps it in the appropriate container (inline div or DrawerContent).

### New Dependency

- Add ShadCN Drawer component (`npx shadcn@latest add drawer`) — based on Vaul.

## No Changes To

- Server actions, data fetching, filter/search/pagination components.
- Detail panel content sections (account info, auth details, activity log).
- Confirmation dialogs (remain in UserTable).
