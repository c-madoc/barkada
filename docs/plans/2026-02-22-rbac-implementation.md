# RBAC Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add role-based access control with an admin role, admin sidebar section with collapsible dropdown, admin pages (Users, Settings), and a "View as User" toggle for admins.

**Architecture:** Simple `role` text column on `profiles` table. First user auto-assigned admin. Authorization enforced at three layers: database (RLS), server (layout redirect), UI (conditional rendering). "View as" state stored in cookie, not DB.

**Tech Stack:** Next.js 16 (App Router), Supabase (Postgres + RLS), Tailwind v4, ShadCN UI

---

### Task 1: Database Migration — Add Role Column & Update Trigger

**Files:**
- Create: `supabase/migrations/<timestamp>_add_role_column.sql`

**Step 1: Create the migration file**

Run: `npx supabase migration new add_role_column`

This creates an empty migration file in `supabase/migrations/`.

**Step 2: Write the migration SQL**

```sql
-- Add role column to profiles
ALTER TABLE public.profiles
ADD COLUMN role text DEFAULT 'user' NOT NULL;

-- Replace the handle_new_user trigger function to assign admin to first user
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  user_count int;
BEGIN
  SELECT count(*) INTO user_count FROM public.profiles;

  INSERT INTO public.profiles (id, first_name, last_name, role)
  VALUES (
    new.id,
    new.raw_user_meta_data ->> 'first_name',
    new.raw_user_meta_data ->> 'last_name',
    CASE WHEN user_count = 0 THEN 'admin' ELSE 'user' END
  );
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RLS: Admins can read all profiles (for user management)
CREATE POLICY "Admins can view all profiles"
  ON public.profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles AS p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- RLS: Admins can update role on any profile
CREATE POLICY "Admins can update any profile"
  ON public.profiles FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles AS p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );
```

**Step 3: Apply the migration locally**

Run: `npx supabase db push --local`

Expected: Migration applied successfully.

**Step 4: Verify in Supabase Studio**

Open http://127.0.0.1:54323 and check that the `profiles` table now has a `role` column with default `'user'`.

**Step 5: Commit**

```bash
git add supabase/migrations/
git commit -m "feat: add role column to profiles with admin auto-assignment"
```

---

### Task 2: Authorization Helpers

**Files:**
- Create: `src/features/auth/roles.ts`

**Step 1: Create the roles helper module**

```typescript
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export type UserRole = "admin" | "user";

export function isAdmin(role: string | null | undefined): boolean {
  return role === "admin";
}

export async function getUserRole(): Promise<UserRole> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return "user";

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  return (profile?.role as UserRole) ?? "user";
}

export async function requireAdmin(): Promise<void> {
  const role = await getUserRole();
  if (!isAdmin(role)) {
    redirect("/dashboard");
  }
}
```

**Step 2: Commit**

```bash
git add src/features/auth/roles.ts
git commit -m "feat: add role authorization helpers"
```

---

### Task 3: View-As Cookie Helpers

**Files:**
- Create: `src/features/auth/view-as.ts` (server action + helpers)

**Step 1: Create the view-as module**

```typescript
"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getUserRole, isAdmin } from "./roles";

const VIEW_AS_COOKIE = "view-as-role";

export async function getViewAsRole(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(VIEW_AS_COOKIE)?.value ?? null;
}

export async function getEffectiveRole(): Promise<string> {
  const realRole = await getUserRole();
  if (!isAdmin(realRole)) return realRole;

  const viewAs = await getViewAsRole();
  return viewAs ?? realRole;
}

export async function toggleViewAs(): Promise<void> {
  const realRole = await getUserRole();
  if (!isAdmin(realRole)) return;

  const cookieStore = await cookies();
  const current = cookieStore.get(VIEW_AS_COOKIE)?.value;

  if (current === "user") {
    cookieStore.delete(VIEW_AS_COOKIE);
  } else {
    cookieStore.set(VIEW_AS_COOKIE, "user", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24, // 24 hours
    });
  }

  revalidatePath("/", "layout");
}
```

**Step 2: Commit**

```bash
git add src/features/auth/view-as.ts
git commit -m "feat: add view-as role toggle with cookie storage"
```

---

### Task 4: Update Nav Config with Admin Items

**Files:**
- Modify: `src/lib/nav.ts`

**Step 1: Add admin nav items and page routes**

Add imports at the top alongside existing import:

```typescript
import { LayoutDashboard, Users, Settings } from "lucide-react";
```

Add after `navItems` array (before `pageRoutes`):

```typescript
export const adminNavItems: NavItem[] = [
  { title: "Users", href: "/admin/users", icon: Users },
  { title: "Settings", href: "/admin/settings", icon: Settings },
];
```

Add admin page routes to the `pageRoutes` record:

```typescript
"/admin/users": {
  title: "User Management",
  description: "Manage users and roles",
},
"/admin/settings": {
  title: "App Settings",
  description: "Configure application settings",
},
```

Note: Remove the `Settings` import from `lucide-react` since it's already imported at the top of `app-sidebar.tsx` — but in `nav.ts` it needs to be imported fresh. Check that `Settings` isn't already imported in `nav.ts` (it isn't — only `LayoutDashboard` is currently imported).

**Step 2: Commit**

```bash
git add src/lib/nav.ts
git commit -m "feat: add admin nav items and page routes"
```

---

### Task 5: Update Dashboard Layout to Pass Role

**Files:**
- Modify: `src/app/(dashboard)/layout.tsx`

**Step 1: Fetch role in layout and pass to sidebar**

Update the profile query to also select `role`:

```typescript
.select("first_name, last_name, avatar_url, role")
```

Add `role` to the `userInfo` object:

```typescript
const userInfo = {
  email: user?.email ?? "",
  firstName: profile?.first_name ?? "",
  lastName: profile?.last_name ?? "",
  avatarUrl: profile?.avatar_url ?? null,
  role: (profile?.role as string) ?? "user",
};
```

Also import and call `getEffectiveRole` from view-as, and pass it:

```typescript
import { getViewAsRole } from "@/features/auth/view-as";
```

At the end of the data fetching section, add:

```typescript
const viewAsRole = await getViewAsRole();
```

Pass both to `AppSidebar`:

```tsx
<AppSidebar user={userInfo} viewAsRole={viewAsRole} />
```

And to `MobileHeader` — but `MobileHeader` is a client component that doesn't take user props currently. We'll handle mobile in Task 7.

**Step 2: Commit**

```bash
git add src/app/(dashboard)/layout.tsx
git commit -m "feat: pass user role and view-as state to sidebar"
```

---

### Task 6: Update Sidebar with Admin Section and View-As Toggle

**Files:**
- Modify: `src/components/app-sidebar.tsx`

**Step 1: Update UserInfo interface and imports**

Add to the `UserInfo` interface:

```typescript
role: string;
```

Add new imports:

```typescript
import { Shield, ChevronDown, Eye, EyeOff } from "lucide-react";
import { adminNavItems } from "@/lib/nav";
import { toggleViewAs } from "@/features/auth/view-as";
import { isAdmin } from "@/features/auth/roles";
import { usePathname } from "next/navigation";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
```

Update the component signature to accept `viewAsRole`:

```typescript
export function AppSidebar({
  user,
  viewAsRole,
}: {
  user: UserInfo;
  viewAsRole: string | null;
}) {
```

**Step 2: Add admin section logic**

Inside the component, add after the existing variable declarations:

```typescript
const pathname = usePathname();
const realIsAdmin = isAdmin(user.role);
const effectiveIsAdmin = realIsAdmin && viewAsRole !== "user";
const isViewingAsUser = realIsAdmin && viewAsRole === "user";
```

**Step 3: Add admin collapsible section in the sidebar**

Insert between `</SidebarContent>` and `{/* Footer: user menu */}` (between lines 100-102):

```tsx
{/* Admin section — bottom of content, above footer */}
{realIsAdmin && (
  <div className="px-2 pb-2">
    {effectiveIsAdmin ? (
      <Collapsible defaultOpen={pathname.startsWith("/admin")}>
        <SidebarMenu>
          <SidebarMenuItem>
            <CollapsibleTrigger asChild>
              <SidebarMenuButton tooltip="Admin" className="px-0">
                <div className="flex w-10 shrink-0 items-center justify-center">
                  <Shield className="size-4" />
                </div>
                <span className="font-medium">Admin</span>
                <ChevronDown className="ml-auto size-4 shrink-0 mr-1 transition-transform duration-200 group-data-[state=open]:rotate-180" />
              </SidebarMenuButton>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <SidebarMenu className="ml-4 border-l pl-2 mt-1">
                {adminNavItems.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild tooltip={item.title} className="px-0">
                      <Link href={item.href}>
                        <div className="flex w-10 shrink-0 items-center justify-center">
                          <item.icon className="size-4" />
                        </div>
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
                {/* View as User toggle */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip="View as User"
                    className="px-0 text-muted-foreground"
                    onClick={() => toggleViewAs()}
                  >
                    <div className="flex w-10 shrink-0 items-center justify-center">
                      <Eye className="size-4" />
                    </div>
                    <span>View as User</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </CollapsibleContent>
          </SidebarMenuItem>
        </SidebarMenu>
      </Collapsible>
    ) : (
      /* When viewing as user — show a return button */
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            tooltip="Return to Admin"
            className="px-0 text-primary"
            onClick={() => toggleViewAs()}
          >
            <div className="flex w-10 shrink-0 items-center justify-center">
              <EyeOff className="size-4" />
            </div>
            <span className="font-medium">Return to Admin</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    )}
  </div>
)}
```

**Step 4: Update MobileNav pass-through**

In the mobile branch (line 63-67), pass the new props through to `MobileNav`:

```tsx
<MobileNav user={user} viewAsRole={viewAsRole} />
```

**Step 5: Commit**

```bash
git add src/components/app-sidebar.tsx
git commit -m "feat: add admin section with collapsible dropdown and view-as toggle"
```

---

### Task 7: Update Mobile Nav with Admin Section

**Files:**
- Modify: `src/components/mobile-nav.tsx`

**Step 1: Update MobileNav props and imports**

Add to imports:

```typescript
import { Shield, Eye, EyeOff } from "lucide-react";
import { adminNavItems } from "@/lib/nav";
import { toggleViewAs } from "@/features/auth/view-as";
import { isAdmin } from "@/features/auth/roles";
```

Add `role` to the `UserInfo` interface:

```typescript
role: string;
```

Update the component signature:

```typescript
export function MobileNav({
  user,
  viewAsRole,
}: {
  user: UserInfo;
  viewAsRole: string | null;
}) {
```

**Step 2: Add admin role logic**

After existing variable declarations inside the component:

```typescript
const realIsAdmin = isAdmin(user.role);
const effectiveIsAdmin = realIsAdmin && viewAsRole !== "user";
const isViewingAsUser = realIsAdmin && viewAsRole === "user";
```

**Step 3: Add admin section in mobile nav**

Insert after the closing `</nav>` tag (after line 82) and before the Theme toggle `<Separator />` (line 84):

```tsx
{/* Admin section */}
{realIsAdmin && (
  <>
    <Separator />
    <div className="p-2">
      {effectiveIsAdmin ? (
        <>
          <div className="flex items-center gap-2 px-3 py-2">
            <Shield className="size-4 text-muted-foreground" />
            <span className="text-sm font-medium text-muted-foreground">Admin</span>
          </div>
          <ul className="space-y-1">
            {adminNavItems.map((item) => {
              const isActive = pathname.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpenMobile(false)}
                    className={`flex h-12 items-center gap-3 rounded-md px-3 text-base transition-colors ${
                      isActive
                        ? "bg-accent text-accent-foreground font-medium"
                        : "text-foreground hover:bg-accent hover:text-accent-foreground"
                    }`}
                  >
                    <item.icon className="size-5" />
                    <span>{item.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <button
            onClick={() => toggleViewAs()}
            className="flex h-12 w-full items-center gap-3 rounded-md px-3 text-base text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            <Eye className="size-5" />
            <span>View as User</span>
          </button>
        </>
      ) : (
        <button
          onClick={() => toggleViewAs()}
          className="flex h-12 w-full items-center gap-3 rounded-md px-3 text-base text-primary transition-colors hover:bg-accent"
        >
          <EyeOff className="size-5" />
          <span className="font-medium">Return to Admin</span>
        </button>
      )}
    </div>
  </>
)}
```

**Step 4: Commit**

```bash
git add src/components/mobile-nav.tsx
git commit -m "feat: add admin section to mobile nav"
```

---

### Task 8: Create Admin Layout with Route Protection

**Files:**
- Create: `src/app/(dashboard)/admin/layout.tsx`

**Step 1: Create the admin layout**

```typescript
import { requireAdmin } from "@/features/auth/roles";
import { getEffectiveRole } from "@/features/auth/view-as";
import { isAdmin } from "@/features/auth/roles";
import { redirect } from "next/navigation";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Check effective role (respects view-as toggle)
  const effectiveRole = await getEffectiveRole();
  if (!isAdmin(effectiveRole)) {
    redirect("/dashboard");
  }

  return <>{children}</>;
}
```

**Step 2: Commit**

```bash
git add src/app/(dashboard)/admin/layout.tsx
git commit -m "feat: add admin layout with role-based route protection"
```

---

### Task 9: Create Admin Users Page

**Files:**
- Create: `src/features/admin/actions.ts`
- Create: `src/app/(dashboard)/admin/users/page.tsx`

**Step 1: Create admin server actions**

```typescript
"use server";

import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/roles";
import { revalidatePath } from "next/cache";
import type { UserRole } from "@/features/auth/roles";

export async function getUsers() {
  await requireAdmin();
  const supabase = await createClient();

  const { data: users, error } = await supabase
    .from("profiles")
    .select("id, first_name, last_name, avatar_url, role, created_at")
    .order("created_at", { ascending: true });

  if (error) {
    return { error: error.message, users: [] };
  }

  // Get emails from auth — we need the service role for this,
  // but since we're querying profiles (which links to auth.users),
  // we can join the user's own email. For now, return profiles only.
  // Email will be fetched separately or added to profiles if needed.
  return { users: users ?? [], error: null };
}

export async function updateUserRole(userId: string, role: UserRole) {
  await requireAdmin();
  const supabase = await createClient();

  // Prevent admins from removing their own admin role
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user?.id === userId && role !== "admin") {
    return { error: "You cannot remove your own admin role" };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ role })
    .eq("id", userId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/admin/users");
  return { error: null };
}
```

**Step 2: Create the Users page**

```tsx
import { createClient } from "@/lib/supabase/server";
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
import { RoleSelect } from "./role-select";

export default async function AdminUsersPage() {
  const supabase = await createClient();

  const { data: users } = await supabase
    .from("profiles")
    .select("id, first_name, last_name, avatar_url, role, created_at")
    .order("created_at", { ascending: true });

  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser();

  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">User Management</h1>
        <p className="text-muted-foreground">Manage users and their roles.</p>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="hidden sm:table-cell">Joined</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users?.map((profile) => {
              const fullName =
                [profile.first_name, profile.last_name]
                  .filter(Boolean)
                  .join(" ") || "Unknown User";
              const initials =
                [profile.first_name, profile.last_name]
                  .filter(Boolean)
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase() || "U";
              const isCurrentUser = profile.id === currentUser?.id;

              return (
                <TableRow key={profile.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="h-8 w-8">
                        {profile.avatar_url && (
                          <AvatarImage
                            src={profile.avatar_url}
                            alt={fullName}
                          />
                        )}
                        <AvatarFallback className="text-xs">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {fullName}
                          {isCurrentUser && (
                            <span className="text-muted-foreground ml-1">
                              (you)
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        profile.role === "admin" ? "default" : "secondary"
                      }
                    >
                      {profile.role}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">
                    {new Date(profile.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <RoleSelect
                      userId={profile.id}
                      currentRole={profile.role}
                      isCurrentUser={isCurrentUser}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
            {(!users || users.length === 0) && (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-8">
                  <p className="text-muted-foreground">No users found.</p>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
```

**Step 3: Create the RoleSelect client component**

Create: `src/app/(dashboard)/admin/users/role-select.tsx`

```tsx
"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateUserRole } from "@/features/admin/actions";
import { useTransition } from "react";
import { toast } from "sonner";

export function RoleSelect({
  userId,
  currentRole,
  isCurrentUser,
}: {
  userId: string;
  currentRole: string;
  isCurrentUser: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function handleRoleChange(newRole: string) {
    startTransition(async () => {
      const result = await updateUserRole(
        userId,
        newRole as "admin" | "user"
      );
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("Role updated successfully");
      }
    });
  }

  return (
    <Select
      defaultValue={currentRole}
      onValueChange={handleRoleChange}
      disabled={isPending || isCurrentUser}
    >
      <SelectTrigger className="w-24 h-8">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="admin">Admin</SelectItem>
        <SelectItem value="user">User</SelectItem>
      </SelectContent>
    </Select>
  );
}
```

**Step 4: Commit**

```bash
git add src/features/admin/ src/app/(dashboard)/admin/users/
git commit -m "feat: add admin users page with role management"
```

---

### Task 10: Create Admin Settings Page (Placeholder)

**Files:**
- Create: `src/app/(dashboard)/admin/settings/page.tsx`

**Step 1: Create the settings placeholder page**

```tsx
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Settings } from "lucide-react";

export default function AdminSettingsPage() {
  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">App Settings</h1>
        <p className="text-muted-foreground">
          Configure application-wide settings.
        </p>
      </div>

      <Card>
        <CardHeader className="items-center text-center py-12">
          <Settings className="size-12 text-muted-foreground mb-4" />
          <CardTitle>App Settings</CardTitle>
          <CardDescription>
            Application settings will be available here. This section is under
            development.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/(dashboard)/admin/settings/
git commit -m "feat: add admin settings placeholder page"
```

---

### Task 11: Install ShadCN Collapsible Component

**Files:**
- Modified by CLI: `src/components/ui/collapsible.tsx` (auto-generated)

**Step 1: Check if collapsible is already installed**

Run: `ls src/components/ui/collapsible.tsx 2>/dev/null && echo "exists" || echo "missing"`

**Step 2: Install if missing**

Run: `npx shadcn@latest add collapsible`

**Step 3: Commit if new file was created**

```bash
git add src/components/ui/collapsible.tsx
git commit -m "feat: add ShadCN collapsible component"
```

---

### Task 12: Update Auth CLAUDE.md with Role Context

**Files:**
- Modify: `src/features/auth/CLAUDE.md`

**Step 1: Add roles section to the auth context doc**

Append to the existing content:

```markdown

## Roles

- `roles.ts` — Authorization helpers: `getUserRole()`, `requireAdmin()`, `isAdmin()`
- `view-as.ts` — "View as" toggle for admins: cookie-based, per-session, doesn't affect real permissions
- Role stored as `text` column on `profiles` table (values: `'admin'`, `'user'`)
- First user auto-assigned `'admin'` by database trigger
- Three-layer authorization: database RLS → server layout redirect → UI conditional rendering

## Gotchas (Roles)

- `getEffectiveRole()` respects the view-as cookie — use for UI/routing decisions
- `getUserRole()` returns the real role — use for permission checks in server actions
- Never use view-as role for actual authorization, only for UI preview
```

**Step 2: Commit**

```bash
git add src/features/auth/CLAUDE.md
git commit -m "docs: update auth CLAUDE.md with role documentation"
```

---

### Task 13: Verify Everything Works End-to-End

**Step 1: Start the dev server**

Run: `npm run dev`

**Step 2: Manual verification checklist**

1. Sign up a new user → should auto-get `admin` role (first user)
2. Check sidebar → should show collapsible "Admin" section at bottom
3. Click "Admin" → should expand showing "Users" and "Settings"
4. Navigate to `/admin/users` → should show user table with your user as admin
5. Navigate to `/admin/settings` → should show placeholder card
6. Click "View as User" → admin section should hide, "Return to Admin" button should appear
7. Try navigating to `/admin/users` while in "View as User" mode → should redirect to `/dashboard`
8. Click "Return to Admin" → admin section should reappear
9. Sign up a second user → should get `user` role
10. Log in as second user → should NOT see admin section in sidebar
11. Second user navigates to `/admin/users` → should redirect to `/dashboard`

**Step 3: Verify on mobile**

1. Use browser DevTools responsive mode (375px width)
2. Open hamburger menu → admin section should appear for admin users
3. View-as toggle should work in mobile nav too

**Step 4: Final commit (if any fixes needed)**

```bash
git add -A
git commit -m "fix: address issues found during RBAC verification"
```
