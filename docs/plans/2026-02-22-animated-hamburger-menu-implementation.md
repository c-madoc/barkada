# Animated Hamburger-to-X Menu Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the PanelLeft sidebar trigger with an animated 3-line hamburger that morphs to X when the mobile nav drawer opens, keeping the icon in the same top-right header position throughout.

**Architecture:** A new `HamburgerButton` client component uses 3 `<span>` bars with CSS transitions driven by `openMobile` state from `useSidebar()`. The `MobileHeader` z-index is raised above the Sheet so the icon stays visible as the drawer slides down. The separate X close button inside `MobileNav` is removed.

**Tech Stack:** React, Tailwind CSS v4 (inline styles for transforms), ShadCN sidebar context (`useSidebar`)

**Design doc:** `docs/plans/2026-02-22-animated-hamburger-menu-design.md`

---

### Task 1: Create `HamburgerButton` component

**Files:**
- Create: `src/components/hamburger-button.tsx`

**Context:** This is a "use client" component. It reads `openMobile` and `toggleSidebar` from the ShadCN `useSidebar()` hook (imported from `@/components/ui/sidebar`). The button must be a 40px touch target (`size-10`) per mobile standards in `src/components/CLAUDE.md`.

**Step 1: Create the component file**

```tsx
// src/components/hamburger-button.tsx
"use client";

import { useSidebar } from "@/components/ui/sidebar";

export function HamburgerButton() {
  const { openMobile, toggleSidebar } = useSidebar();

  return (
    <button
      onClick={toggleSidebar}
      className="relative flex size-10 shrink-0 items-center justify-center"
      aria-label={openMobile ? "Close menu" : "Open menu"}
      aria-expanded={openMobile}
    >
      {/* Top bar */}
      <span
        className="absolute h-0.5 w-5 bg-current transition-all duration-300 ease-in-out"
        style={{
          transform: openMobile
            ? "translateY(0px) rotate(45deg)"
            : "translateY(-6px) rotate(0deg)",
        }}
      />
      {/* Middle bar */}
      <span
        className="absolute h-0.5 w-5 bg-current transition-all duration-300 ease-in-out"
        style={{
          opacity: openMobile ? 0 : 1,
        }}
      />
      {/* Bottom bar */}
      <span
        className="absolute h-0.5 w-5 bg-current transition-all duration-300 ease-in-out"
        style={{
          transform: openMobile
            ? "translateY(0px) rotate(-45deg)"
            : "translateY(6px) rotate(0deg)",
        }}
      />
    </button>
  );
}
```

**Notes:**
- Three bars are stacked via absolute positioning inside the relative container
- Default (closed): bars at -6px, 0px, +6px vertically — creates 3-line hamburger with ~6px gap
- Open: top/bottom bars rotate ±45° and move to center (translateY 0), middle fades out
- `bg-current` inherits the text color so it works in light/dark themes
- Inline `style` is used for `transform` because Tailwind can't do conditional compound transforms cleanly

**Step 2: Verify dev server compiles without errors**

Run: `npm run dev` (should already be running)
Check: No build errors in terminal. Component is not rendered anywhere yet — that's Task 2.

**Step 3: Commit**

```bash
git add src/components/hamburger-button.tsx
git commit -m "feat: create HamburgerButton component with animated hamburger-to-X"
```

---

### Task 2: Wire `HamburgerButton` into `MobileHeader`

**Files:**
- Modify: `src/components/mobile-header.tsx` (lines 1-26)

**Context:** Currently `MobileHeader` imports `SidebarTrigger` from `@/components/ui/sidebar` and renders it as the last child of the `<header>`. Replace it with `HamburgerButton`. Also bump the header z-index from `z-40` to `z-[60]` so it sits above the Sheet overlay (`z-50`).

**Step 1: Update MobileHeader**

Replace the full file with:

```tsx
// src/components/mobile-header.tsx
"use client";

import { usePathname } from "next/navigation";
import { HamburgerButton } from "@/components/hamburger-button";
import { getPageRoute } from "@/lib/nav";

export function MobileHeader() {
  const pathname = usePathname();
  const page = getPageRoute(pathname);

  return (
    <header className="sticky top-0 z-[60] flex h-14 items-center justify-between border-b bg-background px-4 md:hidden">
      <div className="min-w-0">
        <h1 className="text-sm font-semibold leading-tight truncate">
          {page?.title ?? "Procraft"}
        </h1>
        {page?.description && (
          <p className="text-xs text-muted-foreground leading-tight truncate">
            {page.description}
          </p>
        )}
      </div>
      <HamburgerButton />
    </header>
  );
}
```

Changes from current file:
- Import `HamburgerButton` instead of `SidebarTrigger`
- `z-40` → `z-[60]` on `<header>`
- `<SidebarTrigger className="size-10 shrink-0" />` → `<HamburgerButton />`

**Step 2: Visual verification**

Open browser DevTools, switch to mobile viewport (375px width).
- Hamburger (3 lines) should appear on right side of header
- Tap it: bars should animate to X over ~300ms, Sheet slides down
- Tap X: bars animate back to hamburger, Sheet slides up
- Header should stay visible above the dark Sheet overlay

**Step 3: Commit**

```bash
git add src/components/mobile-header.tsx
git commit -m "feat: replace SidebarTrigger with animated HamburgerButton in MobileHeader"
```

---

### Task 3: Remove X close button from `MobileNav` and add top padding

**Files:**
- Modify: `src/components/mobile-nav.tsx` (lines 1-137)

**Context:** The `MobileNav` component currently has its own X close button (lines 48-54) in the user info header. Since the `HamburgerButton` in `MobileHeader` (now z-60, above the Sheet) serves as the close mechanism, this X button is redundant. Remove it. Also add `pt-14` to the outer container so content starts below the sticky header.

**Step 1: Remove X button and unused import, add top padding**

Three changes:

1. Remove `X` from the lucide-react import (line 6):
   - Before: `import { LogOut, Sun, Moon, Monitor, Settings, X } from "lucide-react";`
   - After: `import { LogOut, Sun, Moon, Monitor, Settings } from "lucide-react";`

2. Add `pt-14` to the outer div (line 35):
   - Before: `<div className="flex h-full flex-col">`
   - After: `<div className="flex h-full flex-col pt-14">`

3. Remove the X close button (lines 48-54 — the `<button>` with `aria-label="Close menu"`):
   Delete this entire block:
   ```tsx
   <button
     onClick={() => setOpenMobile(false)}
     className="ml-auto flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
     aria-label="Close menu"
   >
     <X className="size-5" />
   </button>
   ```

**Step 2: Visual verification**

Mobile viewport (375px):
- Open the drawer — user info section should start below the sticky header (no overlap)
- The X button should NOT appear inside the drawer anymore
- Only the animated X in the header serves as close
- User avatar + name section should have no `ml-auto` gap on the right anymore

**Step 3: Commit**

```bash
git add src/components/mobile-nav.tsx
git commit -m "feat: remove redundant X close button from MobileNav, add top padding for header"
```

---

### Task 4: Final integration check and cleanup

**Files:**
- Review: `src/components/app-sidebar.tsx` (no changes expected)

**Context:** The `AppSidebar` renders the Sheet with `h-dvh` (full viewport height). With the header at z-60 sitting on top, and `MobileNav` having `pt-14`, the layout should work correctly without changes to `AppSidebar`. This task is a verification pass.

**Step 1: Full flow verification**

Test in mobile viewport (375px width):
1. Page loads — 3-line hamburger visible on right of header
2. Tap hamburger — bars animate to X, drawer slides down from top
3. Header stays above overlay — X icon clearly visible and tappable
4. Tap a nav link — drawer closes, hamburger animates back, page navigates
5. Open drawer again — tap X — drawer closes smoothly
6. Test in dark mode — bars should use `currentColor` and remain visible
7. Test at 320px width — ensure nothing overflows

**Step 2: Check that `setOpenMobile` is no longer imported/needed from `useSidebar` in `MobileNav`**

If `setOpenMobile` is still used (for nav link clicks that close the drawer), keep it. It's used on line 68 (`onClick={() => setOpenMobile(false)}`), so it stays.

**Step 3: Commit (only if changes were needed)**

```bash
git add -A
git commit -m "fix: integration adjustments for animated hamburger menu"
```

Skip this commit if no changes were made.
