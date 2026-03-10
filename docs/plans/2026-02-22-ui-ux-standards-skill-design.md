# UI/UX Standards Skill Design

## Goal

Create a single skill (`ui-ux-standards`) with two auto-detected modes:

1. **Discovery mode** — Interactive questionnaire that walks through UI/UX decisions and writes standards to contextual CLAUDE.md files
2. **Enforcement mode** — Silently applies established standards when building pages/components

## Mode Detection

Check for `## UI/UX Standards` sections in contextual CLAUDE.md files:
- `src/components/CLAUDE.md`
- `src/app/CLAUDE.md`
- Root `CLAUDE.md`

If sections are missing → discovery mode. If present → enforcement mode.

## Discovery Mode

### Process

1. Read project state (globals.css, installed ShadCN components, existing pages)
2. Walk through 4 areas in order, presenting strongly opinionated defaults for each
3. User approves or tweaks each area's defaults
4. Write approved standards to contextual CLAUDE.md files
5. Recommend ShadCN components to install based on decisions

### Area 1: Layout & Spacing

- Page max-width per route group (full-bleed marketing vs constrained dashboard)
- Spacing scale standardization (section gaps, card padding, form field spacing)
- Responsive strategy (mobile-first breakpoints, collapse vs stack behavior)
- Grid system conventions (CSS Grid vs Flexbox, column patterns)

### Area 2: Typography & Color

- Heading hierarchy (Tailwind text sizes → h1-h4 mapping, weights)
- Body text defaults (size, line height, max-width for readability)
- Color usage rules (primary vs secondary vs muted, text color hierarchy)
- Semantic colors (destructive, success, warning application patterns)

### Area 3: Component Patterns

- Form conventions (label placement, error message style, field grouping, button placement)
- Card usage (when cards vs bare content, card header patterns)
- Loading states (skeleton patterns, spinner usage, button loading text)
- Empty states (empty page/section appearance, CTAs for empty data)
- Error states (error boundaries, inline errors, toast notifications)

### Area 4: Page Structure

- Dashboard pages (header with title/description/actions, content area)
- Marketing pages (section structure, hero patterns, CTA placement)
- Breadcrumbs (when to use, format)
- Page actions (primary/secondary action placement)

## Standards Output — CLAUDE.md Distribution

### `src/components/CLAUDE.md`

Component Standards section covering:
- Form conventions (label placement, errors, grouping)
- Card usage rules
- Loading/empty/error state patterns
- Button variant usage rules
- Installed ShadCN components and usage patterns
- When to recommend new component installations

### `src/app/CLAUDE.md`

Page & Layout Standards section covering:
- Dashboard page template (header, content, actions)
- Marketing page template (sections, hero, CTAs)
- Breadcrumb rules
- Page action placement
- Container/max-width per route group
- Spacing scale (section gaps, padding)
- Responsive breakpoints and behavior
- Grid/flex patterns

### Root `CLAUDE.md`

Typography & Color section covering:
- Heading hierarchy (sizes, weights)
- Body text defaults
- Readability constraints
- Semantic color rules
- Text color hierarchy

## Enforcement Mode

Behavior (silent, no interaction):
1. Read all contextual CLAUDE.md files with UI/UX sections
2. Apply every standard when building pages/components
3. When a needed component isn't installed, ask user to install via `npx shadcn@latest add <component>`
4. Never deviate from documented standards without explicit user approval

## Skill File

Location: `.claude/skills/ui-ux-standards.md`

Skill type: **Rigid** in discovery mode (follow checklist exactly), **silent** in enforcement mode (just apply standards).

Trigger conditions:
- Building/creating pages or components
- Work in `src/app/` or `src/components/`
- Explicit requests about UI standards or design system

## Technical Notes

- Stack: ShadCN New York style + Tailwind CSS v4 + OKLCH colors + Geist fonts
- ShadCN install command: `npx shadcn@latest add <component>`
- Theme config lives in `src/app/globals.css` (no tailwind.config.ts)
- Dark mode via `next-themes` with class strategy
