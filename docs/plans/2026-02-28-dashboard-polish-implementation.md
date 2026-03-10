# Dashboard Polish Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Bring the "clean, airy" feel from the reference UI into the dashboard — subtler dark mode cards, lighter description text, pill-shaped filters, hover micro-interactions, and gradient timeline — then codify these as standard patterns in CLAUDE.md files.

**Architecture:** Theme-level change to dark mode card color in globals.css, then component-level refinements to the changelog timeline (our showcase page). Finally, update three CLAUDE.md files so all future dashboard work follows these patterns.

**Tech Stack:** Tailwind CSS v4 (globals.css custom properties), React/Next.js components, ShadCN UI

---

### Task 1: Subtler dark mode card color

**Files:**
- Modify: `apps/web/src/app/globals.css` (lines 89, 91)

**Step 1: Edit the dark mode card and popover values**

In `globals.css`, inside the `.dark` block, change:

```css
/* Before */
--card: oklch(0.265 0 0);
--popover: oklch(0.265 0 0);

/* After */
--card: oklch(0.235 0 0);
--popover: oklch(0.235 0 0);
```

This reduces the lightness gap between card and background from 0.055 to 0.025 — cards feel embedded rather than boxed.

**Step 2: Verify visually**

Run: `npm run dev:web`

Open the dashboard in dark mode. Cards, dialogs, and popovers should look more subtle — still distinguishable from the background but no longer stark boxes. Check:
- Settings page cards
- Notification popover
- Changelog page cards
- Sidebar (should be unaffected — it has its own `--sidebar` token)

**Step 3: Commit**

```bash
git add apps/web/src/app/globals.css
git commit -m "style: subtler dark mode card/popover background"
```

---

### Task 2: Polish changelog timeline component

**Files:**
- Modify: `apps/web/src/features/changelog/components/changelog-timeline.tsx`

This task applies all the visual refinements to the changelog timeline. Work through each sub-change in order.

**Step 1: Filter pills — switch to rounded-full**

Find the filter pills section (around line 188-201). Change the Button elements to use `rounded-full` for the pill shape:

```tsx
{/* Before */}
<div className="flex flex-wrap gap-1.5">
  {filterOptions.map((option) => (
    <Button
      key={option.value}
      variant={activeFilter === option.value ? "default" : "outline"}
      size="sm"
      onClick={() => setActiveFilter(option.value)}
      className="h-8 text-xs"
      aria-pressed={activeFilter === option.value}
    >
      {option.label}
    </Button>
  ))}
</div>

{/* After */}
<div className="flex flex-wrap gap-1.5">
  {filterOptions.map((option) => (
    <Button
      key={option.value}
      variant={activeFilter === option.value ? "default" : "outline"}
      size="sm"
      onClick={() => setActiveFilter(option.value)}
      className="h-8 rounded-full text-xs px-4"
      aria-pressed={activeFilter === option.value}
    >
      {option.label}
    </Button>
  ))}
</div>
```

Key changes: `rounded-full` for pill shape, `px-4` for wider horizontal padding.

**Step 2: Version block spacing — more breathing room**

Find the version block wrapper (around line 219). Change `pb-12` to `pb-14`:

```tsx
{/* Before */}
className="relative pl-8 pb-12 last:pb-0"

{/* After */}
className="relative pl-8 pb-14 last:pb-0"
```

**Step 3: Timeline line — gradient fade**

Find the timeline line div (around line 223). Replace the solid background with a gradient:

```tsx
{/* Before */}
<div className="absolute left-[5px] top-3 bottom-0 w-px bg-border" />

{/* After */}
<div className="absolute left-[5px] top-3 bottom-0 w-px bg-gradient-to-b from-border via-border to-transparent" />
```

**Step 4: Item cards — hover nudge micro-interaction**

Find the item card div (around line 260). Add the translateX hover and update the transition:

```tsx
{/* Before */}
className="rounded-lg border bg-card p-4 transition-colors hover:bg-accent/50"

{/* After */}
className="rounded-xl border bg-card p-4 transition-all hover:bg-accent/50 hover:translate-x-0.5"
```

Key changes: `rounded-xl` (slightly rounder), `transition-all` (covers both color and transform), `hover:translate-x-0.5` (subtle rightward nudge).

**Step 5: Description text — lighter weight**

Find the item description paragraph (around line 269). Add `font-light`:

```tsx
{/* Before */}
<p className="text-sm text-muted-foreground leading-relaxed">

{/* After */}
<p className="text-sm font-light text-muted-foreground leading-relaxed">
```

**Step 6: Subscription bar — rounder corners**

Find the subscription toggle container (around line 165). Bump the radius:

```tsx
{/* Before */}
className="flex items-center justify-between rounded-lg border bg-card p-4"

{/* After */}
className="flex items-center justify-between rounded-xl border bg-card p-4"
```

**Step 7: Verify visually**

Run: `npm run dev:web`

Open `/dashboard/changelog` in dark mode. Check:
- Filter pills are fully rounded (pill shape)
- Version blocks have more vertical breathing room
- Timeline line fades out at the bottom
- Item cards nudge right on hover
- Description text is visibly lighter weight
- Subscription bar has rounded corners

**Step 8: Commit**

```bash
git add apps/web/src/features/changelog/components/changelog-timeline.tsx
git commit -m "style(changelog): polish timeline with pill filters, hover nudge, gradient line, lighter descriptions"
```

---

### Task 3: Update CLAUDE.md files

**Files:**
- Modify: `apps/web/src/app/CLAUDE.md`
- Modify: `apps/web/src/components/CLAUDE.md`
- Modify: `apps/web/src/features/changelog/CLAUDE.md`

**Step 1: Update app/CLAUDE.md — add content page spacing + dark mode philosophy**

Add a new section after the existing "Spacing Scale" table:

```markdown
### Content Page Spacing

Reader-style pages (changelog, activity feed, blog) use more generous spacing than form/table pages:

| Use | Class | Size |
|-----|-------|------|
| Between content blocks | `pb-14` | 56px |
| Filter pills to content | `space-y-8` | 32px |
| Items within a block | `space-y-2` | 8px |

### Dark Mode Card Philosophy

Cards should feel like subtle surface lifts, not distinct boxes. The `--card` token in dark mode is only slightly lighter than `--background` (lightness gap ~0.025 in OKLCH). Avoid adding extra shadows or borders that make cards feel heavy. Let the content define the visual hierarchy, not the container.
```

**Step 2: Update components/CLAUDE.md — add polish patterns**

Add a new section after the existing "Button Variant Usage" table:

```markdown
### Dashboard Polish Patterns

These patterns create the "clean, airy" feel across the dashboard. Apply where appropriate — not every component needs all of them.

**Pill-shaped filters:** Use `rounded-full px-4` on filter/toggle buttons (not all buttons — only category filters, tag selectors, and similar toggle groups). Keep standard `rounded-md` for action buttons.

**Light description text:** Use `font-light` on secondary descriptive text in content pages (changelog item descriptions, notification bodies, card descriptions). Do NOT apply to form labels, table cells, or navigation text.

**Card hover nudge:** Use `hover:translate-x-0.5 transition-all` on list-style cards (timeline items, feed items). This gives a subtle spatial response. Do NOT apply to form cards, settings cards, or static containers.

**Card corner radius:** Use `rounded-xl` (not `rounded-lg`) on content cards in reader-style pages. Form/settings cards keep `rounded-lg` or the ShadCN Card default.

**Timeline gradients:** Vertical timeline lines should use `bg-gradient-to-b from-border via-border to-transparent` to fade out at the bottom rather than ending abruptly.
```

**Step 3: Update changelog/CLAUDE.md — document the applied styles**

Add a "Styling" section to the changelog feature CLAUDE.md after the existing content:

```markdown
## Styling

The user-facing timeline follows the dashboard polish patterns:
- Filter pills: `rounded-full` pill-shaped ShadCN Buttons
- Item cards: `rounded-xl` with `hover:translate-x-0.5 transition-all` nudge
- Descriptions: `font-light` for lighter visual weight
- Timeline line: gradient fade via `bg-gradient-to-b from-border via-border to-transparent`
- Version block spacing: `pb-14` (56px) for generous breathing room
- Subscription bar: `rounded-xl` container
```

**Step 4: Commit**

```bash
git add apps/web/src/app/CLAUDE.md apps/web/src/components/CLAUDE.md apps/web/src/features/changelog/CLAUDE.md
git commit -m "docs: add dashboard polish patterns to CLAUDE.md files"
```

---

### Task 4: Build verification

**Step 1: Clean and build**

```bash
rm -rf apps/web/.next && npm run build:web
```

Expected: Build succeeds with no errors. These are CSS/class-only changes and documentation updates, so there should be no type errors.

**Step 2: Commit if any fixes needed**

If build reveals issues, fix and commit with an appropriate message.
