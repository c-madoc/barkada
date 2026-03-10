# Unified "Users & Access" Admin Page — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Consolidate admin Users, Invites, and Waitlist pages into a single "Users & Access" page with a segmented control to switch views, removing 2 sidebar items.

**Architecture:** The existing `/admin/users` page becomes the unified entry point. A segmented control switches between three views (Users, Invites, Waitlist), each rendering its own table + 40/60 detail panel. The `view` query param controls which view is active. Invite settings move to Admin Settings > Features.

**Tech Stack:** Next.js 16 (async server components), React client components, ShadCN UI, Tailwind CSS, Supabase

---

### Task 1: Update admin nav — remove Invites and Waitlist

**Files:**
- Modify: `apps/web/src/lib/nav.ts`

**Step 1: Remove nav items**

In `apps/web/src/lib/nav.ts`, remove the Invites and Waitlist entries from `adminNavItems`:

```typescript
// Remove these two lines:
{ title: "Invites", href: "/admin/invites", icon: UserPlus },
{ title: "Waitlist", href: "/admin/waitlist", icon: ClipboardList },
```

Also remove the unused imports `UserPlus` and `ClipboardList` from the lucide-react import if they're no longer used anywhere.

**Step 2: Commit**

```bash
git add apps/web/src/lib/nav.ts
git commit -m "refactor: remove invites and waitlist from admin sidebar nav"
```

---

### Task 2: Create the segmented view switcher component

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/users/view-switcher.tsx`

**Step 1: Build the segmented control**

Create a client component that renders three segments: Users, Invites, Waitlist. Each segment shows its label + count badge. Clicking a segment updates the URL query param `?view=users|invites|waitlist` via `useRouter().replace()`.

```tsx
"use client";

import { useRouter, useSearchParams } from "next/navigation";

type View = "users" | "invites" | "waitlist";

interface ViewSwitcherProps {
  counts: { users: number; invites: number; waitlist: number };
}

export function ViewSwitcher({ counts }: ViewSwitcherProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentView = (searchParams.get("view") as View) || "users";

  function switchView(view: View) {
    const params = new URLSearchParams();
    if (view !== "users") params.set("view", view);
    router.replace(`/admin/users${params.toString() ? `?${params}` : ""}`);
  }

  const segments: { key: View; label: string; count: number }[] = [
    { key: "users", label: "Users", count: counts.users },
    { key: "invites", label: "Invites", count: counts.invites },
    { key: "waitlist", label: "Waitlist", count: counts.waitlist },
  ];

  return (
    <div className="inline-flex items-center rounded-lg border bg-muted p-1 gap-1">
      {segments.map((seg) => (
        <button
          key={seg.key}
          onClick={() => switchView(seg.key)}
          className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            currentView === seg.key
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {seg.label}
          <span
            className={`rounded-full px-1.5 py-0.5 text-xs ${
              currentView === seg.key
                ? "bg-primary/10 text-primary"
                : "bg-muted-foreground/10 text-muted-foreground"
            }`}
          >
            {seg.count}
          </span>
        </button>
      ))}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/users/view-switcher.tsx
git commit -m "feat: add segmented view switcher component for admin users page"
```

---

### Task 3: Create the invite detail panel

**Files:**
- Create: `apps/web/src/features/invites/components/admin-invite-detail.tsx`

**Step 1: Build the invite detail panel**

Model this after `apps/web/src/features/waitlist/components/admin-waitlist-detail.tsx` (176 lines). The panel shows:
- Recipient email and name (if available)
- Invite status badge (reuse `StatusBadge` style from `apps/web/src/app/(dashboard)/admin/users/shared.tsx`)
- Invited by (name + email)
- Role assigned
- Key dates: sent, expires, accepted (if applicable)
- Accepted by (if accepted — name + email)
- Actions: Revoke button (only for pending invites)

Use the `AdminInvite` type from the existing invite table component. Import `revokeInvite` from `@/features/invites/actions`.

The component signature:

```tsx
"use client";

interface AdminInviteDetailProps {
  invite: AdminInvite;
  onUpdate?: () => void;
}

export function AdminInviteDetail({ invite, onUpdate }: AdminInviteDetailProps) {
  // ... render invite details with revoke action
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/invites/components/admin-invite-detail.tsx
git commit -m "feat: add invite detail panel component for 40/60 split view"
```

---

### Task 4: Refactor invite table to use 40/60 split layout

**Files:**
- Modify: `apps/web/src/features/invites/components/admin-invite-table.tsx`

**Step 1: Add 40/60 split pattern**

Refactor `AdminInviteTable` to match the layout pattern in `admin-waitlist-table.tsx`:

1. Add state: `selectedId`, `panelOpen`, `isMobile` (via media query or window width check)
2. Wrap the table in the flex container with `w-full md:w-2/5` when panel is open
3. Add the detail panel container at `md:w-3/5` using `AdminInviteDetail`
4. Add mobile Drawer fallback
5. Make table rows clickable to select an invite
6. Hide some columns when panel is open (e.g., Invited by, Accepted by)
7. Remove the page header from inside this component (it will be in the parent page now)

Key layout structure to follow:
```tsx
<div className="flex gap-4 flex-1 min-h-0">
  <div className={`rounded-md border transition-all duration-300 min-w-0 overflow-y-auto ${
    panelOpen ? "w-full md:w-2/5" : "w-full"
  }`}>
    {/* table content */}
  </div>
  {panelOpen && !isMobile && (
    <div className="hidden md:flex md:flex-col md:w-3/5 border rounded-md h-full overflow-hidden">
      <AdminInviteDetail invite={selectedInvite} onUpdate={handleRefresh} />
    </div>
  )}
</div>
{isMobile && selectedId && (
  <Drawer open={panelOpen} onOpenChange={...}>
    <DrawerContent className="h-[85vh]">
      <AdminInviteDetail invite={selectedInvite} onUpdate={handleRefresh} />
    </DrawerContent>
  </Drawer>
)}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/invites/components/admin-invite-table.tsx
git commit -m "refactor: update invite table to use 40/60 split layout with detail panel"
```

---

### Task 5: Update the unified users page server component

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/users/page.tsx`

**Step 1: Fetch data for all three views**

Update the server component to:

1. Read the `view` query param from `searchParams` (default to `"users"`)
2. Fetch counts for all three views (for the segmented control badges)
3. Based on `view`, fetch the appropriate detailed data:
   - `"users"` → fetch users (existing `getUsers()`)
   - `"invites"` → fetch invites (existing `getInvites()` from `@/features/invites/queries`)
   - `"waitlist"` → fetch waitlist entries (existing `getWaitlistEntries()` from `@/features/waitlist/admin-actions`)
4. Render the page header ("Users & Access"), `ViewSwitcher`, and the appropriate table component

**Important:** Always fetch all three counts for the switcher badges. Only fetch detailed table data for the active view. Use `Promise.all` for the count queries.

The page header and subtitle should change from "User Management" to:
- Title: **"Users & Access"**
- Subtitle: "Manage users, invitations, and waitlist."

**Step 2: Wire up the conditional rendering**

Below the `ViewSwitcher`, conditionally render:
- `view === "users"` → existing `<UserSearch />`, `<UserFilters />`, `<UserTable />`, `<UserTablePagination />`
- `view === "invites"` → `<AdminInviteTable />` (which now has its own search/filters built in)
- `view === "waitlist"` → `<AdminWaitlistTable />` (which now has its own search/filters built in)

**Step 3: Check for count queries**

Check existing query files for count-only queries. If they don't exist, add lightweight count queries:
- `apps/web/src/features/admin/queries.ts` — check for user count
- `apps/web/src/features/invites/queries.ts` — check for invite count
- `apps/web/src/features/waitlist/admin-actions.ts` — check for waitlist count

If counts aren't available from existing queries, add simple `select count` queries or extract `totalCount` from existing responses.

**Step 4: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/users/page.tsx
git commit -m "feat: unify users page with segmented view switcher for users/invites/waitlist"
```

---

### Task 6: Move invite settings to Admin Settings > Features

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/settings/features/page.tsx`
- Reference: `apps/web/src/features/invites/components/invite-settings-form.tsx`
- Reference: `apps/web/src/features/admin/components/feature-settings-form.tsx`

**Step 1: Add invite settings to the features page**

The features page at `apps/web/src/app/(dashboard)/admin/settings/features/page.tsx` currently fetches settings like `allow_signups`, `enable_notifications`, etc. Add the invite-related settings to this page:

- `invites_enabled` (already a feature flag — may already be here)
- `invite_expiry_days`
- `invite_limit_count`
- `invite_limit_period_days`

Check if `invites_enabled` is already present. If not, add it to the fetch list and render it as a toggle in the features form.

For the invite-specific numeric settings (expiry, limits), add a new section/card below the existing feature toggles, or integrate them as conditional fields that appear when `invites_enabled` is on. Use the same field patterns from `invite-settings-form.tsx`.

**Step 2: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/settings/features/page.tsx
git add apps/web/src/features/admin/components/feature-settings-form.tsx
git commit -m "feat: move invite settings to admin features settings page"
```

---

### Task 7: Add redirects from old routes

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/invites/page.tsx`
- Modify: `apps/web/src/app/(dashboard)/admin/waitlist/page.tsx`

**Step 1: Replace old pages with redirects**

Replace the contents of both old page files with simple Next.js redirects:

`admin/invites/page.tsx`:
```tsx
import { redirect } from "next/navigation";

export default function AdminInvitesPage() {
  redirect("/admin/users?view=invites");
}
```

`admin/waitlist/page.tsx`:
```tsx
import { redirect } from "next/navigation";

export default function AdminWaitlistPage() {
  redirect("/admin/users?view=waitlist");
}
```

This ensures any bookmarked or linked URLs still work.

**Step 2: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/invites/page.tsx
git add apps/web/src/app/(dashboard)/admin/waitlist/page.tsx
git commit -m "refactor: redirect old invite and waitlist routes to unified users page"
```

---

### Task 8: Clean up — remove unused invite form and settings sidebar

**Files:**
- Check if `apps/web/src/features/invites/components/invite-settings-form.tsx` is still used elsewhere (user settings?). If only used on admin invites page, it can remain for now since the admin page is just a redirect.
- Check if `apps/web/src/features/invites/components/invite-form.tsx` `isAdmin` prop usage is now dead — the admin invite form was removed.
- Remove the `InviteForm` import and `isAdmin` usage from the old admin invites page (already replaced with redirect).

**Step 1: Verify no remaining references**

Search for imports of `InviteSettingsForm` and the `isAdmin` prop of `InviteForm` to confirm they're only used in the old admin invites page (now a redirect).

**Step 2: Remove dead code if safe**

If `InviteSettingsForm` is only imported in the old admin invites page, leave it for now (the redirect means it won't be loaded). Clean up can happen later.

**Step 3: Commit**

```bash
git add -A
git commit -m "chore: clean up unused imports from invite page consolidation"
```

---

### Task 9: Verify and test manually

**Step 1: Run the dev server**

```bash
npm run dev:web
```

**Step 2: Test the following flows**

1. Navigate to `/admin/users` — should show "Users & Access" with segmented control, Users view active
2. Click "Invites" segment — URL changes to `?view=invites`, invite table loads with 40/60 split
3. Click "Waitlist" segment — URL changes to `?view=waitlist`, waitlist table loads
4. Click "Users" segment — back to users, no `view` param in URL
5. Navigate to `/admin/invites` directly — should redirect to `/admin/users?view=invites`
6. Navigate to `/admin/waitlist` directly — should redirect to `/admin/users?view=waitlist`
7. Check sidebar — only "Users" item, no "Invites" or "Waitlist"
8. Check Admin Settings > Features — invite settings present
9. Test invite detail panel — click an invite row, detail panel appears at 60% width
10. Test mobile — segmented control visible, detail panels open in drawers

**Step 3: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix: address issues found during manual testing"
```
