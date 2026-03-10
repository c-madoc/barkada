# Changelog Timeline UI Design

## Problem

The user-facing changelog page (`/dashboard/changelog`) uses a basic accordion layout that feels boring — category badge, date, title, expand to see body. It works but lacks visual personality.

## Decision

Replace the accordion with a vertical timeline layout. All content visible by default (no expand/collapse). Category-colored dots on the timeline line for visual scanning.

## Design

### Layout

Vertical timeline with a thin line (`border-l-2 border-muted`) running down the left side. Each entry has a colored dot positioned on the line, with content to the right.

### Structure Per Entry

```
      Feb 28, 2026
  ●━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  ┃   Improvement
  ┃
  ┃   Test entry
  ┃
  ┃   Full body content rendered
  ┃   from Tiptap HTML, always
  ┃   visible — no accordion.
  ┃
  ┃   Learn more →
  ┃
  ┃   Posted by Admin User
```

### Category Colors

| Category | Dot color | Badge style |
|----------|-----------|-------------|
| `new_feature` | `bg-emerald-500` | Soft green background |
| `improvement` | `bg-blue-500` | Soft blue background |
| `bug_fix` | `bg-amber-500` | Soft amber background |
| `announcement` | `bg-violet-500` | Soft purple background |

### Changes From Current

1. **Remove accordion** — content always fully visible, editorial feel
2. **Timeline line** — thin vertical `border-l-2 border-muted` running continuously
3. **Category-colored dots** — small circle (~10px) on the timeline, colored per category
4. **Date above the dot** — `text-xs text-muted-foreground`
5. **Category as colored text label** — softer, category-specific color variants
6. **Title** — bumped to `text-lg font-semibold`
7. **Body** — full prose content always rendered
8. **Author line** — `text-xs text-muted-foreground` at bottom
9. **Spacing** — generous `py-8` between entries

### What Stays

- `max-w-2xl mx-auto` container
- DOMPurify for HTML sanitization
- "Learn more" external link when `action_url` exists
- Page header with title + subtitle (hidden on mobile)
- `markChangelogSeen()` call on page load

### Files Changed

- `apps/web/src/features/changelog/components/changelog-list.tsx` — rewrite from accordion to timeline

### Files No Longer Needed

- Accordion import can be removed from changelog-list (still used elsewhere)
