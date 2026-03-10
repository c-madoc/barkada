# Admin User Management — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a full-featured admin user management page with server-side search, filters, sorting, pagination, a user detail slide-over panel, and admin actions (suspend, delete, password reset, edit profile).

**Architecture:** Server components with URL-based state (`?q=`, `?role=`, `?status=`, `?sort=`, `?order=`, `?page=`, `?per_page=`). Client components only for interactive bits (debounced search, filter dropdowns). Postgres function `admin_get_users` handles the complex join between `profiles` and `auth.users`. Sheet component for slide-over detail panel.

**Tech Stack:** Next.js 16 (App Router), Supabase (Postgres + Auth Admin API), ShadCN UI, Tailwind CSS v4

**Design doc:** `docs/plans/2026-02-23-admin-user-management-design.md`

---

### Task 1: Database migration — Add status, last_seen, and suspended_reason columns

**Files:**
- Create: `supabase/migrations/<timestamp>_add_user_status_and_last_seen.sql`

**Step 1: Create the migration**

```sql
-- Add status and last_seen columns to profiles
ALTER TABLE public.profiles
ADD COLUMN status text DEFAULT 'active' NOT NULL,
ADD COLUMN last_seen timestamptz,
ADD COLUMN suspended_reason text;

-- Add check constraint for valid status values
ALTER TABLE public.profiles
ADD CONSTRAINT profiles_status_check CHECK (status IN ('active', 'suspended'));

-- Index for filtering by status
CREATE INDEX idx_profiles_status ON public.profiles(status);

-- Index for sorting/filtering by last_seen
CREATE INDEX idx_profiles_last_seen ON public.profiles(last_seen);

-- Composite index for common admin query patterns (status + role)
CREATE INDEX idx_profiles_status_role ON public.profiles(status, role);
```

**Step 2: Apply the migration**

Run: `npx supabase migration new add_user_status_and_last_seen`
Then paste the SQL above into the generated file.
Run: `npx supabase db push --local`

**Step 3: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(db): add status, last_seen, suspended_reason columns to profiles"
```

---

### Task 2: Database migration — Create admin_get_users Postgres function

**Files:**
- Create: `supabase/migrations/<timestamp>_create_admin_get_users_function.sql`

**Step 1: Create the migration**

This function joins `profiles` with `auth.users` to get email, applies search/filters, and returns paginated results. It runs as `SECURITY DEFINER` so it can access `auth.users`.

```sql
-- Function to get users for admin management page
-- Joins profiles with auth.users to get email and auth metadata
-- Supports search, filtering, sorting, and pagination
CREATE OR REPLACE FUNCTION public.admin_get_users(
  search_query text DEFAULT NULL,
  role_filter text DEFAULT NULL,
  status_filter text DEFAULT NULL,
  joined_after timestamptz DEFAULT NULL,
  joined_before timestamptz DEFAULT NULL,
  sort_column text DEFAULT 'created_at',
  sort_order text DEFAULT 'asc',
  page_number int DEFAULT 1,
  page_size int DEFAULT 10,
  inactive_threshold_days int DEFAULT 30
)
RETURNS TABLE (
  id uuid,
  first_name text,
  last_name text,
  email text,
  avatar_url text,
  role text,
  status text,
  last_seen timestamptz,
  created_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  total_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  offset_val int;
  computed_status text;
BEGIN
  offset_val := (page_number - 1) * page_size;

  RETURN QUERY
  WITH filtered AS (
    SELECT
      p.id,
      p.first_name,
      p.last_name,
      au.email,
      p.avatar_url,
      p.role,
      p.status AS raw_status,
      p.last_seen,
      p.created_at,
      au.email_confirmed_at,
      au.last_sign_in_at,
      -- Compute effective status: suspended overrides, then check last_seen for inactive
      CASE
        WHEN p.status = 'suspended' THEN 'suspended'
        WHEN p.last_seen IS NULL THEN 'inactive'
        WHEN p.last_seen < (now() - (inactive_threshold_days || ' days')::interval) THEN 'inactive'
        ELSE 'active'
      END AS effective_status
    FROM public.profiles p
    INNER JOIN auth.users au ON au.id = p.id
    WHERE
      -- Search filter: match name or email
      (search_query IS NULL OR search_query = '' OR
        p.first_name ILIKE '%' || search_query || '%' OR
        p.last_name ILIKE '%' || search_query || '%' OR
        au.email ILIKE '%' || search_query || '%' OR
        (p.first_name || ' ' || p.last_name) ILIKE '%' || search_query || '%'
      )
      -- Role filter
      AND (role_filter IS NULL OR role_filter = '' OR p.role = role_filter)
      -- Date range filters
      AND (joined_after IS NULL OR p.created_at >= joined_after)
      AND (joined_before IS NULL OR p.created_at <= joined_before)
  ),
  status_filtered AS (
    SELECT * FROM filtered
    WHERE
      status_filter IS NULL OR status_filter = '' OR effective_status = status_filter
  ),
  counted AS (
    SELECT count(*) AS cnt FROM status_filtered
  )
  SELECT
    sf.id,
    sf.first_name,
    sf.last_name,
    sf.email,
    sf.avatar_url,
    sf.role,
    sf.effective_status AS status,
    sf.last_seen,
    sf.created_at,
    sf.email_confirmed_at,
    sf.last_sign_in_at,
    c.cnt AS total_count
  FROM status_filtered sf
  CROSS JOIN counted c
  ORDER BY
    CASE WHEN sort_column = 'name' AND sort_order = 'asc' THEN sf.first_name END ASC NULLS LAST,
    CASE WHEN sort_column = 'name' AND sort_order = 'desc' THEN sf.first_name END DESC NULLS LAST,
    CASE WHEN sort_column = 'email' AND sort_order = 'asc' THEN sf.email END ASC NULLS LAST,
    CASE WHEN sort_column = 'email' AND sort_order = 'desc' THEN sf.email END DESC NULLS LAST,
    CASE WHEN sort_column = 'role' AND sort_order = 'asc' THEN sf.role END ASC,
    CASE WHEN sort_column = 'role' AND sort_order = 'desc' THEN sf.role END DESC,
    CASE WHEN sort_column = 'status' AND sort_order = 'asc' THEN sf.effective_status END ASC,
    CASE WHEN sort_column = 'status' AND sort_order = 'desc' THEN sf.effective_status END DESC,
    CASE WHEN sort_column = 'last_seen' AND sort_order = 'asc' THEN sf.last_seen END ASC NULLS LAST,
    CASE WHEN sort_column = 'last_seen' AND sort_order = 'desc' THEN sf.last_seen END DESC NULLS LAST,
    CASE WHEN sort_column = 'created_at' AND sort_order = 'asc' THEN sf.created_at END ASC,
    CASE WHEN sort_column = 'created_at' AND sort_order = 'desc' THEN sf.created_at END DESC,
    sf.created_at ASC  -- default fallback
  LIMIT page_size
  OFFSET offset_val;
END;
$$;

-- Function to get a single user's full detail (for slide-over panel)
CREATE OR REPLACE FUNCTION public.admin_get_user_detail(user_id uuid)
RETURNS TABLE (
  id uuid,
  first_name text,
  last_name text,
  email text,
  avatar_url text,
  role text,
  status text,
  suspended_reason text,
  last_seen timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  raw_app_meta_data jsonb,
  raw_user_meta_data jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Verify caller is admin
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: admin access required';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.first_name,
    p.last_name,
    au.email,
    p.avatar_url,
    p.role,
    p.status,
    p.suspended_reason,
    p.last_seen,
    p.created_at,
    p.updated_at,
    au.email_confirmed_at,
    au.last_sign_in_at,
    au.raw_app_meta_data,
    au.raw_user_meta_data
  FROM public.profiles p
  INNER JOIN auth.users au ON au.id = p.id
  WHERE p.id = user_id;
END;
$$;

-- Function to get user activity from audit log
CREATE OR REPLACE FUNCTION public.admin_get_user_activity(
  target_user_id uuid,
  activity_limit int DEFAULT 20,
  activity_offset int DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  created_at timestamptz,
  ip_address text,
  action text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Verify caller is admin
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: admin access required';
  END IF;

  RETURN QUERY
  SELECT
    aal.id,
    aal.created_at,
    aal.ip::text AS ip_address,
    aal.action::text
  FROM auth.audit_log_entries aal
  WHERE
    -- Filter by actor_id (the user who performed the action)
    aal.actor_id = target_user_id
  ORDER BY aal.created_at DESC
  LIMIT activity_limit
  OFFSET activity_offset;
END;
$$;
```

**Step 2: Apply the migration**

Run: `npx supabase migration new create_admin_user_functions`
Then paste the SQL above into the generated file.
Run: `npx supabase db push --local`

**Step 3: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(db): add admin_get_users, admin_get_user_detail, admin_get_user_activity functions"
```

---

### Task 3: Create types file for admin user management

**Files:**
- Create: `src/features/admin/types.ts`

**Step 1: Create the types file**

```typescript
export interface AdminUser {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  avatar_url: string | null;
  role: string;
  status: string; // 'active' | 'inactive' | 'suspended'
  last_seen: string | null;
  created_at: string;
  email_confirmed_at: string | null;
  last_sign_in_at: string | null;
  total_count: number;
}

export interface AdminUserDetail {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  avatar_url: string | null;
  role: string;
  status: string;
  suspended_reason: string | null;
  last_seen: string | null;
  created_at: string;
  updated_at: string;
  email_confirmed_at: string | null;
  last_sign_in_at: string | null;
  raw_app_meta_data: Record<string, unknown> | null;
  raw_user_meta_data: Record<string, unknown> | null;
}

export interface UserActivity {
  id: string;
  created_at: string;
  ip_address: string | null;
  action: string;
}

export interface UserSearchParams {
  q?: string;
  role?: string;
  status?: string;
  joined?: string; // 'all' | '7d' | '30d' | '90d' | 'custom'
  joined_after?: string;
  joined_before?: string;
  sort?: string; // 'name' | 'email' | 'role' | 'status' | 'last_seen' | 'created_at'
  order?: string; // 'asc' | 'desc'
  page?: string;
  per_page?: string;
}

export interface PaginationInfo {
  page: number;
  perPage: number;
  totalCount: number;
  totalPages: number;
}
```

**Step 2: Commit**

```bash
git add src/features/admin/types.ts
git commit -m "feat(admin): add types for user management"
```

---

### Task 4: Add server actions and queries for user management

**Files:**
- Modify: `src/features/admin/actions.ts` (add new actions after existing ones)
- Modify: `src/features/admin/queries.ts` (add new query functions)

**Step 1: Add query functions to `src/features/admin/queries.ts`**

Add these functions after the existing `getAppSettings` function:

```typescript
import type { AdminUser, AdminUserDetail, UserActivity, UserSearchParams, PaginationInfo } from "./types";

// Helper to compute date range from preset
function getDateRange(joined: string): { after: string | null; before: string | null } {
  if (!joined || joined === "all") return { after: null, before: null };
  const now = new Date();
  switch (joined) {
    case "7d":
      return { after: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString(), before: null };
    case "30d":
      return { after: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString(), before: null };
    case "90d":
      return { after: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString(), before: null };
    default:
      return { after: null, before: null };
  }
}

export async function getUsers(params: UserSearchParams): Promise<{
  users: AdminUser[];
  pagination: PaginationInfo;
}> {
  await requireAdmin();
  const supabase = await createClient();

  const page = Math.max(1, parseInt(params.page || "1", 10));
  const perPage = Math.min(50, Math.max(1, parseInt(params.per_page || "10", 10)));
  const sortColumn = params.sort || "created_at";
  const sortOrder = params.order || "asc";

  const dateRange = params.joined === "custom"
    ? { after: params.joined_after || null, before: params.joined_before || null }
    : getDateRange(params.joined || "all");

  const { data, error } = await supabase.rpc("admin_get_users", {
    search_query: params.q || null,
    role_filter: params.role || null,
    status_filter: params.status || null,
    joined_after: dateRange.after,
    joined_before: dateRange.before,
    sort_column: sortColumn,
    sort_order: sortOrder,
    page_number: page,
    page_size: perPage,
    inactive_threshold_days: 30,
  });

  if (error) {
    console.error("Failed to fetch users:", error.message);
    return { users: [], pagination: { page, perPage, totalCount: 0, totalPages: 0 } };
  }

  const users = (data ?? []) as AdminUser[];
  const totalCount = users.length > 0 ? Number(users[0].total_count) : 0;

  return {
    users,
    pagination: {
      page,
      perPage,
      totalCount,
      totalPages: Math.ceil(totalCount / perPage),
    },
  };
}

export async function getUserDetail(userId: string): Promise<AdminUserDetail | null> {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("admin_get_user_detail", {
    user_id: userId,
  });

  if (error || !data || data.length === 0) {
    return null;
  }

  return data[0] as AdminUserDetail;
}

export async function getUserActivity(userId: string, offset = 0): Promise<UserActivity[]> {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("admin_get_user_activity", {
    target_user_id: userId,
    activity_limit: 20,
    activity_offset: offset,
  });

  if (error) {
    console.error("Failed to fetch user activity:", error.message);
    return [];
  }

  return (data ?? []) as UserActivity[];
}
```

**Step 2: Add new server actions to `src/features/admin/actions.ts`**

Add these after the existing `updateAppSettings` function:

```typescript
import { createServiceClient } from "@/lib/supabase/service";

export async function suspendUser(userId: string, reason?: string) {
  await requireAdmin();
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (user?.id === userId) {
    return { error: "You cannot suspend yourself" };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ status: "suspended", suspended_reason: reason || null })
    .eq("id", userId);

  if (error) return { error: error.message };

  revalidatePath("/admin/users");
  return { error: null };
}

export async function unsuspendUser(userId: string) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from("profiles")
    .update({ status: "active", suspended_reason: null })
    .eq("id", userId);

  if (error) return { error: error.message };

  revalidatePath("/admin/users");
  return { error: null };
}

export async function deleteUser(userId: string) {
  await requireAdmin();
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (user?.id === userId) {
    return { error: "You cannot delete yourself" };
  }

  // Use service role client to delete from auth.users (cascades to profiles)
  const serviceClient = createServiceClient();
  const { error } = await serviceClient.auth.admin.deleteUser(userId);

  if (error) return { error: error.message };

  revalidatePath("/admin/users");
  return { error: null };
}

export async function resetUserPassword(userId: string) {
  await requireAdmin();

  // Get user email first
  const serviceClient = createServiceClient();
  const { data: userData, error: fetchError } = await serviceClient.auth.admin.getUserById(userId);

  if (fetchError || !userData.user?.email) {
    return { error: "Could not find user email" };
  }

  // Use the regular client to send the reset email (respects email templates)
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(userData.user.email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/reset-password`,
  });

  if (error) return { error: error.message };

  return { error: null };
}

export async function updateUserProfile(
  userId: string,
  data: { first_name?: string; last_name?: string; role?: UserRole }
) {
  await requireAdmin();
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  // Prevent removing own admin role
  if (user?.id === userId && data.role && data.role !== "admin") {
    return { error: "You cannot remove your own admin role" };
  }

  // Validate role if provided
  if (data.role && data.role !== "admin" && data.role !== "user") {
    return { error: "Invalid role" };
  }

  const updateData: Record<string, string> = {};
  if (data.first_name !== undefined) updateData.first_name = data.first_name;
  if (data.last_name !== undefined) updateData.last_name = data.last_name;
  if (data.role !== undefined) updateData.role = data.role;

  const { error } = await supabase
    .from("profiles")
    .update(updateData)
    .eq("id", userId);

  if (error) return { error: error.message };

  revalidatePath("/admin/users");
  return { error: null };
}
```

**Step 3: Commit**

```bash
git add src/features/admin/queries.ts src/features/admin/actions.ts
git commit -m "feat(admin): add server actions and queries for user management"
```

---

### Task 5: Add last_seen tracking in proxy.ts

**Files:**
- Modify: `src/lib/supabase/proxy.ts:27-28` (add last_seen update after user check)

**Step 1: Add throttled last_seen update**

After the existing `getUser()` call on line 27, add:

```typescript
  // Update last_seen for authenticated users (throttled via cookie to once per 5 min)
  if (user) {
    const lastSeenCookie = request.cookies.get("last_seen_updated");
    if (!lastSeenCookie) {
      // Fire-and-forget — don't block the request
      supabase
        .from("profiles")
        .update({ last_seen: new Date().toISOString() })
        .eq("id", user.id)
        .then(() => {});

      // Set a cookie that expires in 5 minutes to throttle updates
      supabaseResponse.cookies.set("last_seen_updated", "1", {
        maxAge: 300, // 5 minutes
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      });
    }
  }
```

Insert this block right after line 27 (`} = await supabase.auth.getUser();`) and before the redirect logic on line 30.

**Step 2: Commit**

```bash
git add src/lib/supabase/proxy.ts
git commit -m "feat: add throttled last_seen tracking in proxy"
```

---

### Task 6: Build the search bar component

**Files:**
- Create: `src/app/(dashboard)/admin/users/user-search.tsx`

**Step 1: Create the debounced search input**

```tsx
"use client";

import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback, useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

export function UserSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const [value, setValue] = useState(initialQuery);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  // Sync with URL on external changes (e.g., browser back/forward)
  useEffect(() => {
    setValue(searchParams.get("q") || "");
  }, [searchParams]);

  const updateSearch = useCallback(
    (query: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (query) {
        params.set("q", query);
      } else {
        params.delete("q");
      }
      // Reset to page 1 on new search
      params.delete("page");
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams]
  );

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const newValue = e.target.value;
    setValue(newValue);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => updateSearch(newValue), 300);
  }

  function handleClear() {
    setValue("");
    clearTimeout(timerRef.current);
    updateSearch("");
  }

  return (
    <div className="relative flex-1 max-w-sm">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
      <Input
        placeholder="Search users..."
        value={value}
        onChange={handleChange}
        className="pl-9 pr-9"
      />
      {value && (
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-1 top-1/2 -translate-y-1/2 size-7"
          onClick={handleClear}
        >
          <X className="size-3" />
        </Button>
      )}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/(dashboard)/admin/users/user-search.tsx
git commit -m "feat(admin): add debounced user search component"
```

---

### Task 7: Build the filters component

**Files:**
- Create: `src/app/(dashboard)/admin/users/user-filters.tsx`

**Step 1: Create the filters row**

```tsx
"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback } from "react";

export function UserFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const updateFilter = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value && value !== "all") {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      // Reset to page 1 on filter change
      params.delete("page");
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams]
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={searchParams.get("role") || "all"}
        onValueChange={(v) => updateFilter("role", v)}
      >
        <SelectTrigger className="w-28 h-8">
          <SelectValue placeholder="Role" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All roles</SelectItem>
          <SelectItem value="admin">Admin</SelectItem>
          <SelectItem value="user">User</SelectItem>
        </SelectContent>
      </Select>

      <Select
        value={searchParams.get("status") || "all"}
        onValueChange={(v) => updateFilter("status", v)}
      >
        <SelectTrigger className="w-32 h-8">
          <SelectValue placeholder="Status" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          <SelectItem value="active">Active</SelectItem>
          <SelectItem value="inactive">Inactive</SelectItem>
          <SelectItem value="suspended">Suspended</SelectItem>
        </SelectContent>
      </Select>

      <Select
        value={searchParams.get("joined") || "all"}
        onValueChange={(v) => updateFilter("joined", v)}
      >
        <SelectTrigger className="w-32 h-8">
          <SelectValue placeholder="Joined" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All time</SelectItem>
          <SelectItem value="7d">Last 7 days</SelectItem>
          <SelectItem value="30d">Last 30 days</SelectItem>
          <SelectItem value="90d">Last 90 days</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/(dashboard)/admin/users/user-filters.tsx
git commit -m "feat(admin): add user filter dropdowns component"
```

---

### Task 8: Build the pagination component

**Files:**
- Create: `src/app/(dashboard)/admin/users/user-table-pagination.tsx`

**Step 1: Create pagination controls**

```tsx
"use client";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback } from "react";
import type { PaginationInfo } from "@/features/admin/types";

export function UserTablePagination({ pagination }: { pagination: PaginationInfo }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const updateParam = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set(key, value);
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams]
  );

  const { page, perPage, totalCount, totalPages } = pagination;
  const start = (page - 1) * perPage + 1;
  const end = Math.min(page * perPage, totalCount);

  if (totalCount === 0) return null;

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-4">
      <p className="text-sm text-muted-foreground">
        Showing {start}-{end} of {totalCount} users
      </p>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Per page</span>
          <Select
            value={String(perPage)}
            onValueChange={(v) => {
              const params = new URLSearchParams(searchParams.toString());
              params.set("per_page", v);
              params.delete("page"); // Reset to page 1
              router.push(`${pathname}?${params.toString()}`);
            }}
          >
            <SelectTrigger className="w-16 h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="25">25</SelectItem>
              <SelectItem value="50">50</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            disabled={page <= 1}
            onClick={() => updateParam("page", String(page - 1))}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="text-sm text-muted-foreground px-2">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            disabled={page >= totalPages}
            onClick={() => updateParam("page", String(page + 1))}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/(dashboard)/admin/users/user-table-pagination.tsx
git commit -m "feat(admin): add user table pagination component"
```

---

### Task 9: Build the actions menu component

**Files:**
- Create: `src/app/(dashboard)/admin/users/user-actions-menu.tsx`

**Step 1: Create the three-dot actions dropdown**

```tsx
"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Eye, Pencil, Ban, ShieldOff, KeyRound, Trash2 } from "lucide-react";
import type { AdminUser } from "@/features/admin/types";

interface UserActionsMenuProps {
  user: AdminUser;
  isCurrentUser: boolean;
  onView: () => void;
  onEdit: () => void;
  onSuspend: () => void;
  onUnsuspend: () => void;
  onResetPassword: () => void;
  onDelete: () => void;
}

export function UserActionsMenu({
  user,
  isCurrentUser,
  onView,
  onEdit,
  onSuspend,
  onUnsuspend,
  onResetPassword,
  onDelete,
}: UserActionsMenuProps) {
  const isSuspended = user.status === "suspended";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8">
          <MoreHorizontal className="size-4" />
          <span className="sr-only">Actions</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onView}>
          <Eye className="size-4 mr-2" />
          View details
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onEdit} disabled={isCurrentUser}>
          <Pencil className="size-4 mr-2" />
          Edit profile
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {isSuspended ? (
          <DropdownMenuItem onClick={onUnsuspend} disabled={isCurrentUser}>
            <ShieldOff className="size-4 mr-2" />
            Unsuspend
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onClick={onSuspend} disabled={isCurrentUser}>
            <Ban className="size-4 mr-2" />
            Suspend
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onResetPassword}>
          <KeyRound className="size-4 mr-2" />
          Reset password
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onDelete}
          disabled={isCurrentUser}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="size-4 mr-2" />
          Delete user
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/(dashboard)/admin/users/user-actions-menu.tsx
git commit -m "feat(admin): add user actions dropdown menu component"
```

---

### Task 10: Build the user detail slide-over panel

**Files:**
- Create: `src/app/(dashboard)/admin/users/user-detail-panel.tsx`

This is the largest component. It includes: user header, quick actions, info sections, and activity log.

**Step 1: Create the slide-over panel**

```tsx
"use client";

import { useEffect, useState, useTransition } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Ban, ShieldOff, KeyRound, Trash2, Pencil, Copy, Check, Loader2 } from "lucide-react";
import type { AdminUserDetail, UserActivity } from "@/features/admin/types";
import { toast } from "sonner";

interface UserDetailPanelProps {
  userId: string | null;
  onClose: () => void;
  currentUserId: string;
  fetchUserDetail: (userId: string) => Promise<AdminUserDetail | null>;
  fetchUserActivity: (userId: string, offset?: number) => Promise<UserActivity[]>;
  onSuspend: (userId: string) => void;
  onUnsuspend: (userId: string) => void;
  onResetPassword: (userId: string) => void;
  onDelete: (userId: string) => void;
  onEdit: (userId: string) => void;
}

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "active":
      return <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">Active</Badge>;
    case "inactive":
      return <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">Inactive</Badge>;
    case "suspended":
      return <Badge variant="destructive">Suspended</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

function RelativeTime({ date }: { date: string | null }) {
  if (!date) return <span className="text-muted-foreground">Never</span>;
  const now = new Date();
  const then = new Date(date);
  const diffMs = now.getTime() - then.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  let text: string;
  if (diffMin < 1) text = "Just now";
  else if (diffMin < 60) text = `${diffMin}m ago`;
  else if (diffHr < 24) text = `${diffHr}h ago`;
  else if (diffDay < 30) text = `${diffDay}d ago`;
  else text = then.toLocaleDateString();

  return <span>{text}</span>;
}

function CopyableId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button onClick={handleCopy} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground font-mono">
      {id.slice(0, 8)}...
      {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
    </button>
  );
}

function ActivityItem({ activity }: { activity: UserActivity }) {
  const actionLabels: Record<string, string> = {
    login: "Signed in",
    logout: "Signed out",
    token_refreshed: "Session refreshed",
    user_signedup: "Account created",
    user_updated: "Profile updated",
    password_recovery: "Password reset requested",
  };

  return (
    <div className="flex items-start justify-between py-2">
      <div>
        <p className="text-sm">{actionLabels[activity.action] || activity.action}</p>
        {activity.ip_address && (
          <p className="text-xs text-muted-foreground">{activity.ip_address}</p>
        )}
      </div>
      <span className="text-xs text-muted-foreground whitespace-nowrap ml-4">
        <RelativeTime date={activity.created_at} />
      </span>
    </div>
  );
}

export function UserDetailPanel({
  userId,
  onClose,
  currentUserId,
  fetchUserDetail,
  fetchUserActivity,
  onSuspend,
  onUnsuspend,
  onResetPassword,
  onDelete,
  onEdit,
}: UserDetailPanelProps) {
  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [activity, setActivity] = useState<UserActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, startLoadingMore] = useTransition();

  useEffect(() => {
    if (!userId) {
      setUser(null);
      setActivity([]);
      return;
    }

    setLoading(true);
    Promise.all([
      fetchUserDetail(userId),
      fetchUserActivity(userId),
    ]).then(([userDetail, userActivity]) => {
      setUser(userDetail);
      setActivity(userActivity);
      setLoading(false);
    });
  }, [userId, fetchUserDetail, fetchUserActivity]);

  function handleLoadMore() {
    if (!userId) return;
    startLoadingMore(async () => {
      const more = await fetchUserActivity(userId, activity.length);
      setActivity((prev) => [...prev, ...more]);
    });
  }

  const isCurrentUser = userId === currentUserId;
  const fullName = user
    ? [user.first_name, user.last_name].filter(Boolean).join(" ") || "Unknown User"
    : "";
  const initials = user
    ? [user.first_name, user.last_name]
        .filter(Boolean)
        .map((n) => n![0])
        .join("")
        .toUpperCase() || "U"
    : "";
  const isSuspended = user?.status === "suspended";

  const provider = user?.raw_app_meta_data?.provider as string | undefined;

  return (
    <Sheet open={!!userId} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : user ? (
          <>
            <SheetHeader className="pb-0">
              <div className="flex items-start gap-4">
                <Avatar className="size-16">
                  {user.avatar_url && <AvatarImage src={user.avatar_url} alt={fullName} />}
                  <AvatarFallback className="text-lg">{initials}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <SheetTitle className="text-xl truncate">{fullName}</SheetTitle>
                  <SheetDescription className="truncate">{user.email}</SheetDescription>
                  <div className="flex items-center gap-2 mt-2">
                    <StatusBadge status={user.status} />
                    <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                      {user.role}
                    </Badge>
                  </div>
                </div>
              </div>
            </SheetHeader>

            {/* Quick actions */}
            <div className="flex flex-wrap gap-2 px-4">
              <Button variant="outline" size="sm" onClick={() => onEdit(user.id)} disabled={isCurrentUser}>
                <Pencil className="size-3 mr-1" />
                Edit
              </Button>
              {isSuspended ? (
                <Button variant="outline" size="sm" onClick={() => onUnsuspend(user.id)} disabled={isCurrentUser}>
                  <ShieldOff className="size-3 mr-1" />
                  Unsuspend
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={() => onSuspend(user.id)} disabled={isCurrentUser}>
                  <Ban className="size-3 mr-1" />
                  Suspend
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => onResetPassword(user.id)}>
                <KeyRound className="size-3 mr-1" />
                Reset password
              </Button>
              <Button variant="destructive" size="sm" onClick={() => onDelete(user.id)} disabled={isCurrentUser}>
                <Trash2 className="size-3 mr-1" />
                Delete
              </Button>
            </div>

            {user.status === "suspended" && user.suspended_reason && (
              <div className="mx-4 p-3 rounded-md bg-destructive/10 text-sm">
                <p className="font-medium text-destructive">Suspension reason</p>
                <p className="text-muted-foreground mt-1">{user.suspended_reason}</p>
              </div>
            )}

            <Separator className="mx-4" />

            {/* Account info */}
            <div className="px-4 space-y-3">
              <h3 className="text-sm font-semibold">Account Info</h3>
              <div className="grid grid-cols-2 gap-y-2 text-sm">
                <span className="text-muted-foreground">User ID</span>
                <CopyableId id={user.id} />
                <span className="text-muted-foreground">Joined</span>
                <span>{new Date(user.created_at).toLocaleDateString()}</span>
                <span className="text-muted-foreground">Last seen</span>
                <RelativeTime date={user.last_seen} />
                <span className="text-muted-foreground">Email verified</span>
                <span>{user.email_confirmed_at ? "Yes" : "No"}</span>
              </div>
            </div>

            <Separator className="mx-4" />

            {/* Auth details */}
            <div className="px-4 space-y-3">
              <h3 className="text-sm font-semibold">Auth Details</h3>
              <div className="grid grid-cols-2 gap-y-2 text-sm">
                <span className="text-muted-foreground">Provider</span>
                <span className="capitalize">{provider || "email"}</span>
                <span className="text-muted-foreground">Last sign-in</span>
                <RelativeTime date={user.last_sign_in_at} />
              </div>
            </div>

            <Separator className="mx-4" />

            {/* Activity log */}
            <div className="px-4 space-y-3">
              <h3 className="text-sm font-semibold">Activity Log</h3>
              {activity.length === 0 ? (
                <p className="text-sm text-muted-foreground">No activity recorded.</p>
              ) : (
                <div className="divide-y">
                  {activity.map((a) => (
                    <ActivityItem key={a.id} activity={a} />
                  ))}
                </div>
              )}
              {activity.length >= 20 && activity.length % 20 === 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? "Loading..." : "Load more"}
                </Button>
              )}
            </div>
          </>
        ) : (
          <div className="flex items-center justify-center h-full">
            <p className="text-muted-foreground">User not found.</p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/(dashboard)/admin/users/user-detail-panel.tsx
git commit -m "feat(admin): add user detail slide-over panel component"
```

---

### Task 11: Build the user table component (client wrapper)

**Files:**
- Create: `src/app/(dashboard)/admin/users/user-table.tsx`

This is the main client component that ties together the table rows, actions menu, detail panel, and confirmation dialogs.

**Step 1: Create the user table client component**

```tsx
"use client";

import { useState, useTransition } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { toast } from "sonner";
import type { AdminUser, AdminUserDetail, UserActivity } from "@/features/admin/types";
import { UserActionsMenu } from "./user-actions-menu";
import { UserDetailPanel } from "./user-detail-panel";
import {
  suspendUser,
  unsuspendUser,
  deleteUser,
  resetUserPassword,
  updateUserProfile,
} from "@/features/admin/actions";

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "active":
      return <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">Active</Badge>;
    case "inactive":
      return <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">Inactive</Badge>;
    case "suspended":
      return <Badge variant="destructive">Suspended</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

function RelativeTime({ date }: { date: string | null }) {
  if (!date) return <span className="text-muted-foreground">Never</span>;
  const now = new Date();
  const then = new Date(date);
  const diffMs = now.getTime() - then.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffMin < 1) return <span>Just now</span>;
  if (diffMin < 60) return <span>{diffMin}m ago</span>;
  if (diffHr < 24) return <span>{diffHr}h ago</span>;
  if (diffDay < 30) return <span>{diffDay}d ago</span>;
  return <span>{then.toLocaleDateString()}</span>;
}

interface SortableHeaderProps {
  column: string;
  label: string;
  currentSort: string;
  currentOrder: string;
  className?: string;
  onSort: (column: string) => void;
}

function SortableHeader({ column, label, currentSort, currentOrder, className, onSort }: SortableHeaderProps) {
  const isActive = currentSort === column;
  return (
    <TableHead className={className}>
      <button
        className="flex items-center gap-1 hover:text-foreground transition-colors -ml-1 px-1"
        onClick={() => onSort(column)}
      >
        {label}
        {isActive ? (
          currentOrder === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />
        ) : (
          <ArrowUpDown className="size-3 opacity-40" />
        )}
      </button>
    </TableHead>
  );
}

interface UserTableProps {
  users: AdminUser[];
  currentUserId: string;
  fetchUserDetail: (userId: string) => Promise<AdminUserDetail | null>;
  fetchUserActivity: (userId: string, offset?: number) => Promise<UserActivity[]>;
}

export function UserTable({ users, currentUserId, fetchUserDetail, fetchUserActivity }: UserTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentSort = searchParams.get("sort") || "created_at";
  const currentOrder = searchParams.get("order") || "asc";

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [dialogType, setDialogType] = useState<"suspend" | "delete" | "reset" | "edit" | null>(null);
  const [dialogUserId, setDialogUserId] = useState<string | null>(null);
  const [dialogUser, setDialogUser] = useState<AdminUser | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSort(column: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (currentSort === column) {
      params.set("order", currentOrder === "asc" ? "desc" : "asc");
    } else {
      params.set("sort", column);
      params.set("order", "asc");
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  function openDialog(type: "suspend" | "delete" | "reset" | "edit", user: AdminUser) {
    setDialogType(type);
    setDialogUserId(user.id);
    setDialogUser(user);
    setSuspendReason("");
    setDeleteConfirmName("");
    setEditFirstName(user.first_name || "");
    setEditLastName(user.last_name || "");
  }

  function closeDialog() {
    setDialogType(null);
    setDialogUserId(null);
    setDialogUser(null);
  }

  function handleSuspend() {
    if (!dialogUserId) return;
    startTransition(async () => {
      const result = await suspendUser(dialogUserId, suspendReason || undefined);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("User suspended");
        closeDialog();
      }
    });
  }

  function handleUnsuspend(userId: string) {
    startTransition(async () => {
      const result = await unsuspendUser(userId);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("User unsuspended");
      }
    });
  }

  function handleDelete() {
    if (!dialogUserId || !dialogUser) return;
    const expectedName = [dialogUser.first_name, dialogUser.last_name].filter(Boolean).join(" ");
    if (deleteConfirmName !== expectedName) {
      toast.error("Name doesn't match");
      return;
    }
    startTransition(async () => {
      const result = await deleteUser(dialogUserId);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("User deleted");
        closeDialog();
        setSelectedUserId(null);
      }
    });
  }

  function handleResetPassword() {
    if (!dialogUserId) return;
    startTransition(async () => {
      const result = await resetUserPassword(dialogUserId);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("Password reset email sent");
        closeDialog();
      }
    });
  }

  function handleEditProfile() {
    if (!dialogUserId) return;
    startTransition(async () => {
      const result = await updateUserProfile(dialogUserId, {
        first_name: editFirstName,
        last_name: editLastName,
      });
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("Profile updated");
        closeDialog();
      }
    });
  }

  function getUserForAction(userId: string): AdminUser | undefined {
    return users.find((u) => u.id === userId);
  }

  return (
    <>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHeader column="name" label="User" currentSort={currentSort} currentOrder={currentOrder} onSort={handleSort} />
              <SortableHeader column="role" label="Role" currentSort={currentSort} currentOrder={currentOrder} onSort={handleSort} className="hidden sm:table-cell" />
              <SortableHeader column="status" label="Status" currentSort={currentSort} currentOrder={currentOrder} onSort={handleSort} className="hidden sm:table-cell" />
              <SortableHeader column="last_seen" label="Last seen" currentSort={currentSort} currentOrder={currentOrder} onSort={handleSort} className="hidden md:table-cell" />
              <SortableHeader column="created_at" label="Joined" currentSort={currentSort} currentOrder={currentOrder} onSort={handleSort} className="hidden lg:table-cell" />
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => {
              const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ") || "Unknown User";
              const initials = [user.first_name, user.last_name]
                .filter(Boolean)
                .map((n) => n![0])
                .join("")
                .toUpperCase() || "U";
              const isCurrentUser = user.id === currentUserId;

              return (
                <TableRow
                  key={user.id}
                  className="cursor-pointer"
                  onClick={() => setSelectedUserId(user.id)}
                >
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="h-8 w-8">
                        {user.avatar_url && <AvatarImage src={user.avatar_url} alt={fullName} />}
                        <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {fullName}
                          {isCurrentUser && <span className="text-muted-foreground ml-1">(you)</span>}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                      {user.role}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <StatusBadge status={user.status} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                    <RelativeTime date={user.last_seen} />
                  </TableCell>
                  <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">
                    {new Date(user.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                    <UserActionsMenu
                      user={user}
                      isCurrentUser={isCurrentUser}
                      onView={() => setSelectedUserId(user.id)}
                      onEdit={() => openDialog("edit", user)}
                      onSuspend={() => openDialog("suspend", user)}
                      onUnsuspend={() => handleUnsuspend(user.id)}
                      onResetPassword={() => openDialog("reset", user)}
                      onDelete={() => openDialog("delete", user)}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
            {users.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8">
                  <p className="text-muted-foreground">No users found.</p>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Detail Panel */}
      <UserDetailPanel
        userId={selectedUserId}
        onClose={() => setSelectedUserId(null)}
        currentUserId={currentUserId}
        fetchUserDetail={fetchUserDetail}
        fetchUserActivity={fetchUserActivity}
        onSuspend={(id) => {
          const u = getUserForAction(id);
          if (u) openDialog("suspend", u);
        }}
        onUnsuspend={handleUnsuspend}
        onResetPassword={(id) => {
          const u = getUserForAction(id);
          if (u) openDialog("reset", u);
        }}
        onDelete={(id) => {
          const u = getUserForAction(id);
          if (u) openDialog("delete", u);
        }}
        onEdit={(id) => {
          const u = getUserForAction(id);
          if (u) openDialog("edit", u);
        }}
      />

      {/* Suspend Dialog */}
      <Dialog open={dialogType === "suspend"} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Suspend User</DialogTitle>
            <DialogDescription>
              This will prevent {dialogUser ? [dialogUser.first_name, dialogUser.last_name].filter(Boolean).join(" ") : "this user"} from accessing the application.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="suspend-reason">Reason (optional)</Label>
            <Input
              id="suspend-reason"
              placeholder="Enter suspension reason..."
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button variant="destructive" onClick={handleSuspend} disabled={isPending}>
              {isPending ? "Suspending..." : "Suspend"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={dialogType === "delete"} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete User</DialogTitle>
            <DialogDescription>
              This action cannot be undone. Type the user&apos;s full name to confirm.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="delete-confirm">
              Type &quot;{dialogUser ? [dialogUser.first_name, dialogUser.last_name].filter(Boolean).join(" ") : ""}&quot; to confirm
            </Label>
            <Input
              id="delete-confirm"
              value={deleteConfirmName}
              onChange={(e) => setDeleteConfirmName(e.target.value)}
              placeholder="Full name..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={
                isPending ||
                deleteConfirmName !== [dialogUser?.first_name, dialogUser?.last_name].filter(Boolean).join(" ")
              }
            >
              {isPending ? "Deleting..." : "Delete permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={dialogType === "reset"} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              A password reset email will be sent to {dialogUser?.email || "the user"}.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button onClick={handleResetPassword} disabled={isPending}>
              {isPending ? "Sending..." : "Send reset email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Profile Dialog */}
      <Dialog open={dialogType === "edit"} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Profile</DialogTitle>
            <DialogDescription>Update user profile information.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-first-name">First name</Label>
              <Input
                id="edit-first-name"
                value={editFirstName}
                onChange={(e) => setEditFirstName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-last-name">Last name</Label>
              <Input
                id="edit-last-name"
                value={editLastName}
                onChange={(e) => setEditLastName(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button onClick={handleEditProfile} disabled={isPending}>
              {isPending ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/(dashboard)/admin/users/user-table.tsx
git commit -m "feat(admin): add user table client component with actions and dialogs"
```

---

### Task 12: Rewrite the admin users page.tsx (server component)

**Files:**
- Modify: `src/app/(dashboard)/admin/users/page.tsx` (full rewrite)

**Step 1: Rewrite page.tsx**

Replace the entire file. This server component reads URL search params, calls `getUsers()`, and renders the search/filter/table/pagination components.

```tsx
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getUsers } from "@/features/admin/queries";
import { getUserDetail, getUserActivity } from "@/features/admin/queries";
import { UserSearch } from "./user-search";
import { UserFilters } from "./user-filters";
import { UserTable } from "./user-table";
import { UserTablePagination } from "./user-table-pagination";
import type { UserSearchParams } from "@/features/admin/types";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<UserSearchParams>;
}) {
  const params = await searchParams;
  const supabase = await createClient();

  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser();

  const { users, pagination } = await getUsers(params);

  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">User Management</h1>
        <p className="text-muted-foreground">Manage users and their roles.</p>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <Suspense>
            <UserSearch />
          </Suspense>
          <Suspense>
            <UserFilters />
          </Suspense>
        </div>

        <UserTable
          users={users}
          currentUserId={currentUser?.id ?? ""}
          fetchUserDetail={async (userId: string) => {
            "use server";
            return getUserDetail(userId);
          }}
          fetchUserActivity={async (userId: string, offset?: number) => {
            "use server";
            return getUserActivity(userId, offset);
          }}
        />

        <Suspense>
          <UserTablePagination pagination={pagination} />
        </Suspense>
      </div>
    </div>
  );
}
```

**Step 2: Delete the old `role-select.tsx`** — it's no longer needed since role changes are handled through the edit dialog.

Or keep it if you want the inline role selector. The plan removes it to simplify the UI.

**Step 3: Commit**

```bash
git add src/app/(dashboard)/admin/users/page.tsx
git commit -m "feat(admin): rewrite users page with search, filters, sorting, pagination"
```

---

### Task 13: Verify and test

**Step 1: Start local Supabase and apply migrations**

```bash
npx supabase db push --local
```

**Step 2: Start the dev server**

```bash
npm run dev
```

**Step 3: Manual testing checklist**

- [ ] Navigate to `/admin/users` — page loads with user table
- [ ] Search input: type a name, verify debounced URL update and filtered results
- [ ] Filter by role: select "Admin", verify only admins shown
- [ ] Filter by status: select each option, verify filtering works
- [ ] Filter by join date: select "Last 7 days", verify results
- [ ] Click a column header: verify sorting toggles asc/desc
- [ ] Pagination: change per page, navigate pages
- [ ] Click a user row: slide-over panel opens with user details
- [ ] Panel shows: avatar, name, email, status, role, account info, auth details, activity log
- [ ] Suspend action: click suspend, enter reason, confirm — user becomes suspended
- [ ] Unsuspend action: click unsuspend — user becomes active
- [ ] Reset password: click reset, confirm — toast shows success
- [ ] Edit profile: change name, save — name updates in table
- [ ] Delete action: click delete, type name to confirm — user removed
- [ ] Mobile responsive: test at 375px width

**Step 4: Commit any fixes**

```bash
git add -A
git commit -m "fix(admin): address issues found during manual testing"
```

---

### Task 14: Run security advisors check

**Step 1: Check for security advisories**

After all migrations are applied, run the Supabase advisor check to ensure no RLS policies are missing.

**Step 2: Address any findings**

If the advisor flags missing RLS policies or other issues, create targeted migrations to fix them.

**Step 3: Final commit**

```bash
git add -A
git commit -m "chore(admin): address security advisor findings"
```
