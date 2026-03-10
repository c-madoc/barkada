# Error & Loading Boundaries Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add error, loading, and not-found boundaries to the dashboard route group so users see proper feedback during navigation and failures.

**Architecture:** Three files at `src/app/(dashboard)/` — a loading skeleton (server component), an error boundary (client component), and a not-found page (server component). All follow the centered empty-state pattern from `src/components/CLAUDE.md`.

**Tech Stack:** Next.js 16 App Router, Tailwind CSS v4, ShadCN Skeleton component, lucide-react icons

**Note:** No test framework exists in this project. Verification is manual via the dev server.

---

### Task 1: Create loading.tsx skeleton

**Files:**
- Create: `src/app/(dashboard)/loading.tsx`

**Context:**
- The dashboard page template pattern (from `src/app/CLAUDE.md`) is: heading + description + content area
- The layout wraps children in `SidebarProvider` + `AppSidebar` + `MobileHeader` + `<div className="p-4 md:p-6">{children}</div>`
- So `loading.tsx` renders INSIDE the sidebar layout — no need to skeleton the sidebar
- The Skeleton component is at `src/components/ui/skeleton.tsx`: `<div className="bg-accent animate-pulse rounded-md" />`
- Desktop pages show `h1` in a `hidden md:block` wrapper; mobile shows title via `MobileHeader`

**Step 1: Create the loading skeleton**

```tsx
// src/app/(dashboard)/loading.tsx
import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div className="space-y-8">
      {/* Page header skeleton — hidden on mobile (MobileHeader shows title) */}
      <div className="hidden md:block space-y-2">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-5 w-96" />
      </div>

      {/* Content area skeleton */}
      <div className="space-y-4">
        <Skeleton className="h-40 w-full rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Skeleton className="h-32 rounded-lg" />
          <Skeleton className="h-32 rounded-lg" />
          <Skeleton className="h-32 rounded-lg" />
        </div>
      </div>
    </div>
  );
}
```

**Step 2: Verify manually**

Run: `npm run dev`
- Navigate between dashboard pages — the skeleton should flash briefly during server-side data fetching
- Check mobile (< 768px): heading skeleton should be hidden
- Check desktop (>= 768px): heading skeleton should be visible

**Step 3: Commit**

```bash
git add src/app/(dashboard)/loading.tsx
git commit -m "feat: add loading skeleton for dashboard routes"
```

---

### Task 2: Create error.tsx boundary

**Files:**
- Create: `src/app/(dashboard)/error.tsx`

**Context:**
- Must be a `"use client"` component (Next.js requirement for error boundaries)
- Receives `error` and `reset` props — we only use `error`
- Follow empty-state pattern: centered icon + heading + description + CTA
- Uses `destructive` color for the icon (alert triangle)
- Show error message in dev only (`process.env.NODE_ENV === "development"`)
- Link to `/dashboard` instead of a reset button
- Use `Link` from `next/link` for client-side navigation
- Use `AlertTriangle` from `lucide-react`

**Step 1: Create the error boundary**

```tsx
// src/app/(dashboard)/error.tsx
"use client";

import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] text-center px-4">
      <AlertTriangle className="size-12 text-destructive mb-4" />
      <h1 className="text-2xl font-semibold tracking-tight">
        Something went wrong
      </h1>
      <p className="mt-2 text-sm text-muted-foreground max-w-md">
        An unexpected error occurred. Please try again later or return to the
        dashboard.
      </p>
      {process.env.NODE_ENV === "development" && error.message && (
        <pre className="mt-4 max-w-lg text-xs text-left bg-muted p-4 rounded-md overflow-auto whitespace-pre-wrap">
          {error.message}
        </pre>
      )}
      <Button asChild className="mt-6">
        <Link href="/dashboard">Go to Dashboard</Link>
      </Button>
    </div>
  );
}
```

**Step 2: Verify manually**

Run: `npm run dev`
- To test: temporarily add `throw new Error("test error")` to a dashboard page's server component
- Verify the error page renders with the alert triangle icon, heading, message, and dev error details
- Verify the "Go to Dashboard" button navigates back
- Remove the test throw after verifying

**Step 3: Commit**

```bash
git add src/app/(dashboard)/error.tsx
git commit -m "feat: add error boundary for dashboard routes"
```

---

### Task 3: Create not-found.tsx page

**Files:**
- Create: `src/app/(dashboard)/not-found.tsx`

**Context:**
- Server component (no `"use client"` needed)
- Same centered layout pattern as error.tsx for visual consistency
- Use `FileQuestion` icon from lucide-react (or `FileX` — either works)
- Link back to `/dashboard`
- Next.js shows this when `notFound()` is called from a server component in this route group

**Step 1: Create the not-found page**

```tsx
// src/app/(dashboard)/not-found.tsx
import { FileQuestion } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function DashboardNotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] text-center px-4">
      <FileQuestion className="size-12 text-muted-foreground mb-4" />
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-2 text-sm text-muted-foreground max-w-md">
        The page you're looking for doesn't exist or has been moved.
      </p>
      <Button asChild className="mt-6">
        <Link href="/dashboard">Go to Dashboard</Link>
      </Button>
    </div>
  );
}
```

**Step 2: Verify manually**

Run: `npm run dev`
- Navigate to a non-existent dashboard route like `/dashboard/nonexistent`
- Verify the not-found page renders with icon, heading, description, and button
- Verify the button navigates to `/dashboard`

**Step 3: Commit**

```bash
git add src/app/(dashboard)/not-found.tsx
git commit -m "feat: add not-found page for dashboard routes"
```

---

### Task 4: Update dashboard CLAUDE.md

**Files:**
- Modify: `src/app/(dashboard)/CLAUDE.md`

**Context:**
- The contextual CLAUDE.md should document new patterns and decisions
- Add a note about the error/loading/not-found boundaries

**Step 1: Add boundaries section to CLAUDE.md**

Add to the **Patterns** section:

```markdown
- Error/loading/not-found boundaries at route-group root — one set covers all dashboard sub-routes. `loading.tsx` shows a generic page skeleton, `error.tsx` is a client component showing error details in dev only, `not-found.tsx` shows a friendly 404. All use the centered empty-state pattern (icon + heading + description + CTA button).
```

**Step 2: Commit**

```bash
git add src/app/(dashboard)/CLAUDE.md
git commit -m "docs: add error/loading boundary notes to dashboard CLAUDE.md"
```
