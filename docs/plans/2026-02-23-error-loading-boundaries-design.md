# Error & Loading Boundaries — Design

**Date:** 2026-02-23
**Status:** Approved

## Problem

Dashboard routes have no `error.tsx`, `not-found.tsx`, or `loading.tsx`. Users see blank screens during navigation and raw errors on failure.

## Scope

Dashboard route group only (`src/app/(dashboard)/`). Three files at the route-group root.

## Design

### loading.tsx

- Placed at `src/app/(dashboard)/loading.tsx`
- Generic page skeleton matching the dashboard page template pattern (heading block + description line + content placeholders)
- Uses existing `Skeleton` component from `src/components/ui/skeleton.tsx`
- No sidebar skeleton needed — layout renders sidebar before children stream in

### error.tsx

- Placed at `src/app/(dashboard)/error.tsx`
- `"use client"` component (Next.js requirement)
- Centered layout: alert triangle icon, "Something went wrong" heading, brief message, "Go to Dashboard" link
- Dev mode: shows error message text for debugging. Production: generic message only
- Uses `destructive` color token for icon
- Follows empty-state pattern (centered icon + heading + description + CTA)
- No "try again" / `reset()` button

### not-found.tsx

- Placed at `src/app/(dashboard)/not-found.tsx`
- Server component
- Centered layout: icon, "Page not found" heading, description, "Go to Dashboard" link
- Same visual pattern as error page for consistency

## Decisions

- **Route-group level only** — one loading skeleton covers all dashboard sub-routes. Per-page skeletons are overkill for a template.
- **Dashboard only** — no boundaries for (marketing) or (auth) route groups.
- **No try-again button** — error page links back to dashboard only.
- **Dev/prod error message split** — show error details in dev, hide in production.
