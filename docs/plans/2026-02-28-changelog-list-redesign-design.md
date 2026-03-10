# Changelog List UI Redesign

## Date: 2026-02-28

## Summary

Redesign the user-facing changelog page (`/dashboard/changelog`) with category filtering, search, a hero entry for the latest update, improved category badges, and client-side load-more pagination.

## Current State

- ShadCN Accordion with first item auto-expanded
- Type badges (ShadCN Badge variants) shown inside expanded content
- All entries fetched server-side, no filtering or pagination
- File: `apps/web/src/features/changelog/components/changelog-list.tsx`

## Design

### Page Layout (top to bottom)

1. **Page heading** — "What's New" (existing, `hidden md:block`)
2. **Filter bar** — Pill toggle tabs for categories + search input
3. **Hero entry** — Most recent entry, fully expanded, distinct card
4. **Entry list** — Remaining entries as collapsible accordion items
5. **Load more** — Button at bottom, fetches next 20

### Filter Bar

- Horizontal row: category pill toggles left, search input right
- Pills: `All` (default active), `New Feature`, `Improvement`, `Bug Fix`, `Announcement`
- Active pill: filled style. Inactive: outline/ghost
- Search: debounced client-side text filter on title + body text
- All filtering is client-side (no server round-trips)
- When a category is selected, hero entry = most recent of that category
- Mobile: pills wrap, search goes full-width below

### Hero Entry

Most recent entry (or most recent of filtered category) as a prominent card, NOT an accordion:

- Larger title (`text-xl font-semibold`)
- Category dot + label (hidden when filtered to specific category)
- Date and author visible
- Full rich text body rendered
- Action URL link if present
- Larger padding, distinct visual treatment from accordion items below

### Entry List (below hero)

- Standard accordion items, collapsed by default
- Each row: title, date, category dot + label when viewing "All"
- When filtered to specific category: category indicator hidden
- Expand to show full body, action URL, author

### Category Dot + Text Style

Replace ShadCN Badge variants with minimal dot indicator:

- Small colored circle (`size-2 rounded-full`) + `text-xs text-muted-foreground` label
- Colors: green = New Feature, blue = Improvement, amber = Bug Fix, purple = Announcement
- Same dot colors used in filter pills

### Load More Pagination

- Server fetches all published entries (unchanged)
- Client shows first 20 (1 hero + 19 accordion)
- "Load more" ghost button at bottom reveals next 20
- Button hidden when all entries displayed
- No button if total <= 20

### Data Flow

- `page.tsx` stays as server component fetching via `getPublishedChangelogEntries()`
- `ChangelogList` handles: filter state, search state, pagination state, hero extraction, accordion rendering
- No new server actions or API routes needed
