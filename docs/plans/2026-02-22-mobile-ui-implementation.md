# Mobile UI Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the app phone-first with a mobile dashboard header, responsive fixes across all route groups, and updated dev documentation.

**Architecture:** Surgical fixes to existing components. One new element in the dashboard layout (mobile header bar). No new abstractions or wrapper components — uses ShadCN primitives and Tailwind responsive utilities.

**Tech Stack:** Next.js 16, Tailwind CSS v4, ShadCN UI (Sidebar, SidebarTrigger, Sheet)

**Design doc:** `docs/plans/2026-02-22-mobile-ui-design.md`

---

### Task 1: Add viewport metadata to root layout

**Files:**
- Modify: `src/app/layout.tsx`

**Step 1: Add Viewport type import and export**

Add the `Viewport` import and export above the existing `metadata` export in `src/app/layout.tsx`:

```tsx
import type { Metadata, Viewport } from "next";
```

Then add below the `metadata` export:

```tsx
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};
```

**Step 2: Verify dev server still runs**

Run: `npm run dev`
Expected: Compiles without errors. Check localhost in browser — no visual change on desktop.

**Step 3: Commit**

```bash
git add src/app/layout.tsx
git commit -m "feat: add viewport metadata for proper mobile scaling"
```

---

### Task 2: Add mobile header to dashboard layout

**Files:**
- Modify: `src/app/(dashboard)/layout.tsx`

**Step 1: Add mobile header and fix padding**

Replace the current `<main>` block in `src/app/(dashboard)/layout.tsx`:

```tsx
// Current:
<main className="flex-1">
  <div className="p-6">{children}</div>
</main>
```

With:

```tsx
<main className="flex-1">
  <header className="sticky top-0 z-40 flex h-12 items-center gap-2 border-b bg-background px-4 md:hidden">
    <SidebarTrigger />
    <span className="text-sm font-medium">Procraft</span>
  </header>
  <div className="p-4 md:p-6">{children}</div>
</main>
```

Also add the import at the top of the file:

```tsx
import { SidebarTrigger } from "@/components/ui/sidebar";
```

**Step 2: Test on mobile viewport**

Open browser DevTools → responsive mode → 375px width.
Expected:
- Sticky header appears at top with hamburger icon + "Procraft" text
- Tapping hamburger opens the sidebar drawer (Sheet)
- Content has `p-4` padding (not `p-6`)

At 768px+:
- Header is hidden
- Sidebar shows as usual
- Content has `p-6` padding

**Step 3: Commit**

```bash
git add src/app/(dashboard)/layout.tsx
git commit -m "feat: add mobile header with sidebar trigger and responsive padding"
```

---

### Task 3: Fix signup form stacking on mobile

**Files:**
- Modify: `src/features/auth/components/signup-form.tsx:41`

**Step 1: Make name fields stack on mobile**

In `src/features/auth/components/signup-form.tsx`, change line 41 from:

```tsx
<div className="grid grid-cols-2 gap-4">
```

To:

```tsx
<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
```

**Step 2: Test**

Open browser DevTools → responsive mode → 375px width → navigate to `/signup`.
Expected: First name and Last name fields stack vertically on mobile, side-by-side at 640px+.

**Step 3: Commit**

```bash
git add src/features/auth/components/signup-form.tsx
git commit -m "fix: stack signup name fields on mobile"
```

---

### Task 4: Fix marketing hero buttons stacking on mobile

**Files:**
- Modify: `src/app/(marketing)/page.tsx:32`

**Step 1: Make hero CTA buttons stack on small screens**

In `src/app/(marketing)/page.tsx`, change line 32 from:

```tsx
<div className="mt-10 flex items-center justify-center gap-4">
```

To:

```tsx
<div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
```

**Step 2: Also make the header nav buttons stack gracefully**

In `src/app/(marketing)/page.tsx`, change line 11 from:

```tsx
<div className="flex items-center gap-4">
```

To:

```tsx
<div className="flex items-center gap-2 sm:gap-4">
```

**Step 3: Test**

Open browser DevTools → responsive mode → 320px width → navigate to `/`.
Expected:
- Hero buttons stack vertically, full width on mobile
- At 640px+ they go side-by-side
- Header nav buttons have tighter spacing on small screens

**Step 4: Commit**

```bash
git add src/app/(marketing)/page.tsx
git commit -m "fix: stack marketing hero buttons on mobile"
```

---

### Task 5: Improve touch targets

**Files:**
- Modify: `src/components/app-sidebar.tsx:180-190`

**Step 1: Enlarge the sidebar collapse toggle for touch**

The floating collapse button (line 180-190 in `app-sidebar.tsx`) is only `h-6 w-6` — too small for touch. But this button is only visible on desktop (sidebar is a drawer on mobile), so it's fine. Skip this change.

Instead, verify that the `SidebarTrigger` in the new mobile header already meets the 44px minimum. The ShadCN `SidebarTrigger` uses `size="icon"` which renders as `size-7` (28px). Wrap it to ensure 44px touch target:

In `src/app/(dashboard)/layout.tsx`, update the mobile header's `SidebarTrigger`:

```tsx
<SidebarTrigger className="size-10" />
```

This makes the touch target 40px (close to 44px minimum, and the padding area around it in the header provides the remaining touch area).

**Step 2: Test**

Open on actual mobile device or emulator. Tap the hamburger icon — should be easy to hit.

**Step 3: Commit**

```bash
git add src/app/(dashboard)/layout.tsx
git commit -m "fix: enlarge mobile sidebar trigger touch target"
```

---

### Task 6: Update documentation with mobile patterns

**Files:**
- Modify: `CLAUDE.md`
- Modify: `src/app/CLAUDE.md`
- Modify: `src/components/CLAUDE.md`

**Step 1: Add Mobile section to root CLAUDE.md**

Add after the "UI/UX Standards" section in `CLAUDE.md`:

```markdown
## Mobile

- **Target:** Phone-first (< 640px)
- **Approach:** Mobile-first Tailwind — default styles are mobile, enhance with `sm:`/`md:`/`lg:`
- **Breakpoints:** `sm` (640px) / `md` (768px — sidebar switches to drawer) / `lg` (1024px) / `xl` (1280px)
- **Dashboard mobile header:** Sticky bar with `SidebarTrigger` + app name, `md:hidden`
- **Touch targets:** Minimum 40px (`size-10`) on interactive elements
- **Testing:** Browser DevTools responsive mode. Key widths: 320px, 375px, 390px, 768px
```

**Step 2: Update src/app/CLAUDE.md**

Add to the "Container Widths" table, update the Dashboard row:

Change:
```
| Dashboard pages | Full width in sidebar layout, content `p-6` | -- |
```

To:
```
| Dashboard pages | Full width in sidebar layout, content `p-4 md:p-6` | -- |
```

Add a new section after "Responsive":

```markdown
### Mobile Dashboard Header

On mobile (`md:hidden`), the dashboard layout includes a sticky header bar:
- `SidebarTrigger` (hamburger) opens the sidebar drawer
- App name text
- Height: `h-12`, padding: `px-4`
- Located in `src/app/(dashboard)/layout.tsx`, not a separate component
```

**Step 3: Update src/components/CLAUDE.md**

Add after the "Button Variant Usage" section:

```markdown
### Mobile Patterns

- **Class ordering:** Mobile-first. Default classes are mobile, enhanced with `sm:` → `md:` → `lg:`
- **Touch targets:** Minimum `size-10` (40px) on tappable elements. ShadCN `size="icon"` buttons need `className="size-10"` override
- **Stacking:** Use `flex-col sm:flex-row` for button groups and `grid-cols-1 sm:grid-cols-2` for form field pairs
- **Padding:** Dashboard content uses `p-4 md:p-6`
```

**Step 4: Commit**

```bash
git add CLAUDE.md src/app/CLAUDE.md src/components/CLAUDE.md
git commit -m "docs: add mobile UI patterns and conventions"
```

---

### Task 7: Final verification

**Step 1: Run dev server and test all viewports**

Run: `npm run dev`

Test at 375px (iPhone SE) width:
- [ ] `/` — Hero buttons stack, header nav is usable
- [ ] `/signup` — Name fields stack, form is single-column
- [ ] `/login` — Form fits without overflow
- [ ] `/dashboard` — Sticky header with hamburger, tapping opens drawer, padding is comfortable

Test at 768px (tablet):
- [ ] `/dashboard` — Sidebar visible, no mobile header, `p-6` padding

Test at 1024px+ (desktop):
- [ ] Everything works as before — no regressions

**Step 2: Commit any final adjustments if needed**
