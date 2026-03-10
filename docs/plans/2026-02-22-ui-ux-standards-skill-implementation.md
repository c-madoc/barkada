# UI/UX Standards Skill Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Create a two-phase skill that discovers UI/UX standards through interactive questionnaire, then silently enforces them when building pages.

**Architecture:** Single skill file at `~/.claude/skills/ui-ux-standards/SKILL.md` with mode detection (check for `## UI/UX Standards` in contextual CLAUDE.md files). Discovery mode walks through 4 areas presenting opinionated defaults. Enforcement mode silently applies documented standards.

**Tech Stack:** Claude Code skill (YAML frontmatter + Markdown), contextual CLAUDE.md files, ShadCN/Tailwind v4/OKLCH stack

---

### Task 1: Create Skill Directory

**Files:**
- Create: `~/.claude/skills/ui-ux-standards/SKILL.md`

**Step 1: Create the directory**

Run: `mkdir -p ~/.claude/skills/ui-ux-standards`

**Step 2: Create the skill file with frontmatter and mode detection**

Write `~/.claude/skills/ui-ux-standards/SKILL.md` with:

```markdown
---
name: ui-ux-standards
description: >
  Use when building pages, creating components, or modifying UI in a Next.js + ShadCN + Tailwind v4 project.
  Use when asked to define, review, or apply UI/UX standards.
  Use when working in src/app/ or src/components/ directories.
---

# UI/UX Standards

## Overview

Two-phase skill for establishing and enforcing UI/UX standards across a project. Discovery mode defines standards through interactive questionnaire. Enforcement mode silently applies them.

## Mode Detection

Check for `## UI/UX Standards` sections in these files:
- `src/components/CLAUDE.md`
- `src/app/CLAUDE.md`
- Root `CLAUDE.md`

If ANY of these files are missing their `## UI/UX Standards` section → **Discovery Mode**
If ALL exist → **Enforcement Mode**
```

**Step 3: Commit**

```bash
git add ~/.claude/skills/ui-ux-standards/SKILL.md
git commit -m "feat: create ui-ux-standards skill skeleton"
```

---

### Task 2: Write Discovery Mode — Area 1 (Layout & Spacing)

**Files:**
- Modify: `~/.claude/skills/ui-ux-standards/SKILL.md`

**Step 1: Add discovery mode section with Area 1**

Append to SKILL.md after the mode detection section:

```markdown
## Discovery Mode

Walk through each area in order. For each area, present the opinionated defaults below. Use AskUserQuestion to let the user approve or tweak each area. Record all decisions.

<HARD-GATE>
Do NOT skip discovery. Do NOT assume defaults are accepted without asking. Present each area and get explicit approval.
</HARD-GATE>

### Process

1. Read current project state:
   - `src/app/globals.css` (theme config, colors, fonts)
   - `src/components/ui/` (installed ShadCN components)
   - Existing pages in `src/app/` route groups
2. Walk through Areas 1-4, presenting defaults and getting approval
3. Write approved standards to contextual CLAUDE.md files
4. Recommend ShadCN components to install

### Area 1: Layout & Spacing

Present these defaults to the user:

**Page containers:**
- Marketing pages: `max-w-6xl mx-auto px-4 sm:px-6 lg:px-8` (1152px max)
- Dashboard pages: Full width within sidebar layout, content area uses `p-6`
- Auth pages: `max-w-md mx-auto` centered (448px max)

**Spacing scale (standardize on):**
- Section gaps: `space-y-8` (32px) between major sections
- Card padding: `p-6` (24px)
- Form field gaps: `space-y-4` (16px) between fields
- Inline element gaps: `gap-2` (8px) for buttons/badges in a row
- Page header to content: `mb-8` (32px)

**Responsive strategy:**
- Mobile-first: Design for mobile, enhance for larger screens
- Breakpoints: `sm` (640px), `md` (768px), `lg` (1024px), `xl` (1280px)
- Sidebar: Collapses to sheet drawer on mobile (handled by ShadCN sidebar)
- Grids: Stack on mobile, 2-col at `md`, 3-col at `lg`

**Grid patterns:**
- Dashboard content grids: CSS Grid with `grid-cols-1 md:grid-cols-2 lg:grid-cols-3`
- Form layouts: Single column, max-width constrained
- Marketing sections: Flexbox for hero, CSS Grid for feature grids

Ask: "Here are the proposed Layout & Spacing defaults. Approve as-is or tell me what to change."
```

**Step 2: Commit**

```bash
git add ~/.claude/skills/ui-ux-standards/SKILL.md
git commit -m "feat: add discovery mode area 1 - layout & spacing"
```

---

### Task 3: Write Discovery Mode — Area 2 (Typography & Color)

**Files:**
- Modify: `~/.claude/skills/ui-ux-standards/SKILL.md`

**Step 1: Add Area 2**

Append after Area 1:

```markdown
### Area 2: Typography & Color

Present these defaults to the user:

**Heading hierarchy:**
- Page title (h1): `text-3xl font-bold tracking-tight` — One per page
- Section title (h2): `text-2xl font-semibold tracking-tight`
- Subsection (h3): `text-xl font-semibold`
- Card/group title (h4): `text-lg font-semibold`
- All headings: Use `text-foreground`

**Body text:**
- Default body: `text-sm` (14px) — ShadCN convention for dashboard UIs
- Large body (marketing): `text-base` (16px) or `text-lg` (18px)
- Secondary/description text: `text-sm text-muted-foreground`
- Max readable width: `max-w-prose` (65ch) for long-form content

**Color usage rules:**
- `primary` / `primary-foreground`: Main CTAs, active nav items, key interactive elements
- `secondary` / `secondary-foreground`: Secondary buttons, less prominent actions
- `muted` / `muted-foreground`: Backgrounds for subtle areas, helper text, placeholders
- `accent` / `accent-foreground`: Hover states, highlighted items
- `destructive` / `destructive-foreground`: Delete actions, error states, critical warnings

**Text color hierarchy:**
- Primary content: `text-foreground` (default, no class needed)
- Secondary content: `text-muted-foreground`
- Disabled/placeholder: `text-muted-foreground/50`

**Semantic indicators (non-ShadCN, define in globals.css if needed):**
- Success: Green tones for confirmations, completed states
- Warning: Amber/yellow for caution states
- Info: Blue for informational callouts

Ask: "Here are the proposed Typography & Color defaults. Approve as-is or tell me what to change."
```

**Step 2: Commit**

```bash
git add ~/.claude/skills/ui-ux-standards/SKILL.md
git commit -m "feat: add discovery mode area 2 - typography & color"
```

---

### Task 4: Write Discovery Mode — Area 3 (Component Patterns)

**Files:**
- Modify: `~/.claude/skills/ui-ux-standards/SKILL.md`

**Step 1: Add Area 3**

Append after Area 2:

```markdown
### Area 3: Component Patterns

Present these defaults to the user:

**Form conventions:**
- Labels: Above inputs, using `<Label>` component
- Required fields: No asterisk — all fields required unless marked "(optional)"
- Error messages: Below the field, `text-sm text-destructive`, shown after submission
- Field grouping: Related fields in a `<div className="space-y-4">` container
- Form actions: Right-aligned buttons at bottom, primary on right, secondary/cancel on left
- Button loading: Disable button + show loading text ("Saving...", "Creating...")
- Validation: Server-side via server actions, client-side only for immediate feedback (email format, password strength)

**Card usage:**
- Use cards to group related content with clear boundaries
- Cards for: settings sections, data items, feature blocks, stats
- No cards for: page-level wrappers, single-content pages, inline content
- Card header: Use `CardTitle` + `CardDescription` when card needs context
- Card actions: Use `CardAction` in header for card-level actions (edit, delete)

**Loading states:**
- Page loading: `<Skeleton>` blocks matching the expected content layout
- Button loading: Disabled state + loading text (never spinner inside button)
- Data loading: Skeleton rows/cards matching data shape
- Navigation: Instant (no loading state needed for client nav)

**Empty states:**
- Center in content area vertically and horizontally
- Icon (muted, `size={48}`) + heading + description + primary CTA button
- Description explains what will appear once data exists
- CTA is the action to create the first item

**Error states:**
- Form errors: Inline below field or in a destructive alert above the form
- Page errors: Error boundary with friendly message + retry button
- Toast notifications: For async operation failures (use Sonner when installed)
- Never show raw error messages to users

Ask: "Here are the proposed Component Pattern defaults. Approve as-is or tell me what to change."
```

**Step 2: Commit**

```bash
git add ~/.claude/skills/ui-ux-standards/SKILL.md
git commit -m "feat: add discovery mode area 3 - component patterns"
```

---

### Task 5: Write Discovery Mode — Area 4 (Page Structure)

**Files:**
- Modify: `~/.claude/skills/ui-ux-standards/SKILL.md`

**Step 1: Add Area 4**

Append after Area 3:

```markdown
### Area 4: Page Structure

Present these defaults to the user:

**Dashboard pages:**
```tsx
// Standard dashboard page structure
<div className="space-y-8">
  {/* Page header */}
  <div className="flex items-center justify-between">
    <div>
      <h1 className="text-3xl font-bold tracking-tight">Page Title</h1>
      <p className="text-muted-foreground">Brief description of this page.</p>
    </div>
    <div className="flex items-center gap-2">
      {/* Page-level actions */}
      <Button variant="outline">Secondary</Button>
      <Button>Primary Action</Button>
    </div>
  </div>

  {/* Content area */}
  {/* Cards, tables, or content sections here */}
</div>
```

**Marketing pages:**
- Hero section: Large heading (`text-4xl sm:text-5xl lg:text-6xl font-bold`), subtext, 1-2 CTA buttons
- Sections: Alternating content blocks with `py-16 sm:py-24` vertical padding
- Section headings: Centered `text-3xl font-bold` with `text-muted-foreground` subtext
- CTAs: Primary button for main action, ghost/link for secondary
- Full-width sections with `max-w-6xl mx-auto` content constraint

**Breadcrumbs:**
- Show on dashboard pages with depth > 1 (not on root dashboard)
- Place above page title
- Use `text-sm text-muted-foreground` with `/` separators
- Current page not linked, ancestors linked

**Page actions placement:**
- Primary actions: Top-right of page header (aligned with title)
- Destructive actions: Bottom of page or in confirmation dialog, never in header
- Bulk actions: Appear above data table when items selected

Ask: "Here are the proposed Page Structure defaults. Approve as-is or tell me what to change."
```

**Step 2: Commit**

```bash
git add ~/.claude/skills/ui-ux-standards/SKILL.md
git commit -m "feat: add discovery mode area 4 - page structure"
```

---

### Task 6: Write Discovery Mode — Output Phase (CLAUDE.md Writing)

**Files:**
- Modify: `~/.claude/skills/ui-ux-standards/SKILL.md`

**Step 1: Add the output phase instructions**

Append after Area 4:

```markdown
### Output Phase: Write Standards to CLAUDE.md Files

After ALL 4 areas are approved, write the approved standards to contextual CLAUDE.md files.

**1. Write `src/components/CLAUDE.md`**

Add or update a `## UI/UX Standards` section with the approved Component Patterns (Area 3) and any component-specific decisions. Include:
- Form conventions
- Card usage rules
- Loading/empty/error state patterns
- Button variant usage
- List of installed ShadCN components with brief usage notes

**2. Write `src/app/CLAUDE.md`**

Add or update a `## UI/UX Standards` section with the approved Layout & Spacing (Area 1) and Page Structure (Area 4). Include:
- Container/max-width per route group
- Spacing scale
- Responsive breakpoints
- Dashboard page template
- Marketing page template
- Breadcrumb rules
- Page action placement

**3. Update root `CLAUDE.md`**

Add a `## UI/UX Standards` section with the approved Typography & Color (Area 2). Include:
- Heading hierarchy
- Body text defaults
- Color usage rules
- Text color hierarchy

Also add a reference to the contextual files:
```
### Contextual UI/UX Standards
- `src/components/CLAUDE.md` — Component patterns, form conventions, state patterns
- `src/app/CLAUDE.md` — Page layouts, spacing, page structure templates
```

**4. Recommend ShadCN components**

Based on the standards, recommend any components not yet installed that would be needed. Common recommendations:
- `sonner` — Toast notifications for error/success states
- `alert` — Inline error/warning/info messages
- `breadcrumb` — Breadcrumb navigation
- `table` — Data tables for dashboard pages
- `dialog` — Confirmation dialogs for destructive actions
- `badge` — Status indicators, tags
- `tabs` — Content organization

Ask: "Want me to install any of these? `npx shadcn@latest add <component>`"
```

**Step 2: Commit**

```bash
git add ~/.claude/skills/ui-ux-standards/SKILL.md
git commit -m "feat: add discovery output phase - CLAUDE.md writing"
```

---

### Task 7: Write Enforcement Mode

**Files:**
- Modify: `~/.claude/skills/ui-ux-standards/SKILL.md`

**Step 1: Add enforcement mode section**

Append after the discovery mode section:

```markdown
## Enforcement Mode

When all `## UI/UX Standards` sections exist in the contextual CLAUDE.md files, this skill operates silently.

### Behavior

1. **Read standards** — Load UI/UX Standards sections from:
   - `src/components/CLAUDE.md` (component patterns)
   - `src/app/CLAUDE.md` (layout, spacing, page structure)
   - Root `CLAUDE.md` (typography, color)

2. **Apply silently** — When building or modifying pages/components:
   - Follow every documented standard without asking
   - Use the exact Tailwind classes specified
   - Follow the page structure templates
   - Apply component patterns as documented

3. **Recommend components** — When a page needs a ShadCN component not yet installed:
   - Tell the user which component is needed and why
   - Offer to install: `npx shadcn@latest add <component>`

4. **Never deviate** — Do not change documented standards without explicit user approval. If a standard seems wrong for a specific case, ask before deviating.

### Quick Reference

| Area | Where to check | What it covers |
|------|----------------|----------------|
| Layout & spacing | `src/app/CLAUDE.md` | Containers, spacing scale, grids, responsive |
| Typography & color | Root `CLAUDE.md` | Headings, body text, color rules |
| Component patterns | `src/components/CLAUDE.md` | Forms, cards, loading/empty/error states |
| Page structure | `src/app/CLAUDE.md` | Dashboard/marketing templates, breadcrumbs, actions |
```

**Step 2: Commit**

```bash
git add ~/.claude/skills/ui-ux-standards/SKILL.md
git commit -m "feat: add enforcement mode to ui-ux-standards skill"
```

---

### Task 8: Test Skill with Baseline Scenario

**Step 1: Run baseline test WITHOUT the skill**

Launch a subagent with this scenario (skill NOT loaded):
> "Build a settings page for the Procraft dashboard at /dashboard/settings with a profile section showing name and email, and an appearance section with theme toggle."

Document: Does the agent use consistent spacing? Follow any typography hierarchy? Structure the page with header + content? Use appropriate components?

**Step 2: Run the same scenario WITH the skill in enforcement mode**

Create temporary CLAUDE.md files with sample standards, then run the same scenario.

Document: Does the agent follow the standards? Does it use the right Tailwind classes? Does it recommend missing components?

**Step 3: Compare results**

Identify gaps — any standards the agent ignored or misunderstood. Note rationalizations.

**Step 4: Commit test notes**

```bash
git commit -m "test: baseline vs enforcement comparison for ui-ux-standards"
```

---

### Task 9: Refine Skill Based on Test Results

**Files:**
- Modify: `~/.claude/skills/ui-ux-standards/SKILL.md`

**Step 1: Address any gaps found in testing**

Common refinements:
- Add explicit "DO NOT" instructions for common violations
- Strengthen enforcement language for frequently missed standards
- Add red flags table if agents rationalized around standards

**Step 2: Re-test with refined skill**

Run the settings page scenario again. Verify compliance.

**Step 3: Commit**

```bash
git add ~/.claude/skills/ui-ux-standards/SKILL.md
git commit -m "refactor: strengthen ui-ux-standards based on test results"
```

---

### Task 10: Run Discovery Mode for Procraft

**Step 1: Invoke the skill in discovery mode**

With the skill installed and no UI/UX Standards sections in CLAUDE.md files yet, invoke it:
> "I want to establish UI/UX standards for the Procraft project."

**Step 2: Walk through all 4 areas**

Go through each area's defaults, approve or tweak.

**Step 3: Write the CLAUDE.md files**

Let the skill write the approved standards to the three contextual CLAUDE.md files.

**Step 4: Commit**

```bash
git add src/components/CLAUDE.md src/app/CLAUDE.md CLAUDE.md
git commit -m "docs: establish UI/UX standards for Procraft"
```

---
