# Mobile UI Design System — Design Document

**Date:** 2026-02-27
**Status:** Approved
**Goal:** Establish a consistent, clean, modern UI pattern system for the mobile app via component-first refactoring.

## Context

The web app has a mature design system (ShadCN + Tailwind v4, documented in `apps/web/CLAUDE.md`). The mobile app has decent bones (NativeWind, 7 core components, dark mode) but lacks formalized standards and has visual inconsistencies: hardcoded colors, varying spacing, missing common components (Card, Badge, EmptyState), and no layout primitives.

## Design Language

Minimal & airy. Lots of whitespace, subtle borders, flat design. Same aesthetic as the web app's ShadCN look, adapted for React Native.

## Approach: Component-First Refactor

Build from the bottom up:

1. **Design tokens** — Add semantic status colors, create `useThemeColor()` hook
2. **Component library** — Upgrade existing components, add missing ones
3. **Layout primitives** — `ScreenLayout`, `PageHeader` enforce consistent structure
4. **Apply to screens** — Refactor all screens to use new components
5. **Document** — Standards in `apps/mobile/UI_STANDARDS.md`, quick-ref in CLAUDE.md

## Deliverables

### Design Tokens
- Add `success`, `warning`, `info` color tokens to `global.css` + `tailwind.config.js`
- Create `useThemeColor()` hook in `hooks/use-theme-color.ts`
- Eliminate all hardcoded RGB values across codebase

### New Components
- `card.tsx` — Card, CardHeader, CardContent
- `badge.tsx` — 6 variants (default, secondary, destructive, success, warning, outline)
- `empty-state.tsx` — icon + title + description + optional action
- `separator.tsx` — full-width or inset divider
- `screen-layout.tsx` — SafeAreaView + scroll + keyboard avoidance wrapper
- `page-header.tsx` — title + subtitle + rightAction slot

### Component Upgrades
- `button.tsx` — Add `icon` prop, change children to ReactNode, `active:opacity-80`
- `input.tsx` — Use `useThemeColor()` for placeholder color
- `settings-row.tsx` — Use `useThemeColor()` for icon/chevron colors
- `screen-header.tsx` — Use `useThemeColor()` for arrow color, remove bottom border

### Screen Refactors
- All tab screens use `ScreenLayout` + `PageHeader`
- All detail screens use `ScreenLayout hasForm` + `ScreenHeader`
- Replace ad-hoc badges with `Badge` component
- Replace ad-hoc empty states with `EmptyState` component
- Replace manual separator views with `Separator`
- Replace ad-hoc card views with `Card`

### Documentation
- `apps/mobile/UI_STANDARDS.md` — comprehensive design reference
- `apps/mobile/CLAUDE.md` — condensed quick-reference + link to UI_STANDARDS.md
- Root `CLAUDE.md` — UI Standards section pointing to each platform
- `apps/web/CLAUDE.md` — cross-reference to mobile standards

## Typography Scale

| Level | Classes | Use |
|-------|---------|-----|
| Page title | `text-2xl font-bold text-foreground` | One per screen |
| Section heading | `text-xs font-semibold uppercase tracking-wider text-muted-foreground` | Group labels |
| Card/row title | `text-base font-medium text-foreground` | List items, card titles |
| Body | `text-sm text-foreground` | Default content |
| Secondary | `text-sm text-muted-foreground` | Descriptions |
| Caption | `text-xs text-muted-foreground` | Timestamps, metadata |

## Spacing System

- Screen horizontal padding: `px-6` (24px)
- Section gaps: `gap-6` | Form gaps: `gap-4` | List gaps: `gap-3`
- Card padding: `p-4` | Bottom padding: `pb-8`

## Status Color Tokens

| Token | Light | Dark |
|-------|-------|------|
| `success` | `#16a34a` | `#22c55e` |
| `warning` | `#d97706` | `#f59e0b` |
| `info` | `#2563eb` | `#3b82f6` |
