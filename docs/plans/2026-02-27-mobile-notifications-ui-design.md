# Mobile Notifications UI Refresh — Design

**Date:** 2026-02-27
**Scope:** `apps/mobile/app/(app)/(tabs)/notifications.tsx`

## Problem

The notifications screen is visually plain compared to the recently updated You page. It uses a flat FlatList with minimal visual hierarchy, no date grouping, and weak read/unread distinction.

## Design Decisions

- **Grouped cards layout** — Match the You page's iOS grouped settings aesthetic (muted background, rounded card containers)
- **Date sections** — Group notifications by Today, Yesterday, Earlier
- **Color-coded type icons** — Each notification type gets a distinct tinted icon background
- **Subtle unread tint** — Unread rows get a light primary background tint within the card

## Screen Structure

- `ScreenLayout scroll={false} variant="grouped"` — Muted background
- `PageHeader` with "Mark all read" right action (unchanged)
- `SectionList` replaces `FlatList`
- Each section: `SectionHeader` label + rounded card wrapping notification rows
- Inset `Separator` between rows within a card
- `RefreshControl` on the `SectionList`
- `EmptyState` unchanged

## Notification Row

Layout per row inside a card:

- **Icon circle (32px):** Type-specific background tint + matching icon color
- **Title:** `text-sm text-foreground`, `font-semibold` when unread
- **Body:** `text-xs text-muted-foreground`, 2-line max
- **Timestamp:** `text-xs text-muted-foreground/70`, right-aligned on title row
- **Unread dot:** Small `bg-primary` circle next to title
- **Unread background:** `bg-primary/5` on unread rows, plain `bg-card` on read
- **Row padding:** `px-4 py-3` (inside card, card itself has `mx-5`)
- **Press feedback:** `active:opacity-80`

## Color Token Mapping

```ts
const typeColors: Record<NotificationType, { bg: string; icon: string }> = {
  security: { bg: "bg-destructive/10", icon: "destructive" },
  admin:    { bg: "bg-info/10",        icon: "info" },
  system:   { bg: "bg-muted",          icon: "muted-foreground" },
  social:   { bg: "bg-success/10",     icon: "success" },
};
```

All colors use existing semantic tokens. No new tokens needed.

## Date Grouping Logic

Utility function groups notifications into sections:

- **Today:** Created today (local timezone)
- **Yesterday:** Created yesterday
- **Earlier:** Everything else

Empty sections are omitted.

## Files Changed

- `apps/mobile/app/(app)/(tabs)/notifications.tsx` — Main rewrite (SectionList, grouped cards, redesigned rows)

## Out of Scope

- Notification detail screen / expanded view
- Swipe-to-delete or swipe actions
- Notification preferences changes
- Push notification changes
