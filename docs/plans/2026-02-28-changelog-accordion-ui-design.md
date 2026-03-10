# Changelog Accordion UI Redesign

## Date: 2026-02-28

## Problem

The current changelog page is a flat vertical list with category badge, title, date, and body all visible at once. It feels busy and doesn't scale well as entries grow.

## Design

Replace the flat list with a ShadCN Accordion (single-item mode). Each changelog entry becomes a collapsible card.

### Collapsed State (AccordionTrigger)

- Title (font-semibold) on the left
- Date (muted, smaller text) on the right, before the chevron
- No badge, no author — clean and minimal

### Expanded State (AccordionContent)

- Rich HTML body (DOMPurify + prose styling, same as today)
- Optional "Learn more" link if `action_url` exists
- Footer row at bottom: category badge (left) + "Published [date] by [author]" (right, muted)

### Behavior

- `type="single"` — expanding one collapses the other
- `defaultValue={firstEntry.id}` — most recent entry open by default
- Smooth expand/collapse animation (built into ShadCN Accordion)

### Approach

Use the existing ShadCN Accordion component (`apps/web/src/components/ui/accordion.tsx`), built on Radix UI. No new dependencies needed.

## Files Changed

- `apps/web/src/features/changelog/components/changelog-list.tsx` — rewrite to use Accordion

## Decisions

- Title + date only in collapsed state (no badge) — minimal and scannable
- Category badge + full date + author in expanded footer — metadata at the bottom
- Single-item expand mode — keeps page clean and focused
