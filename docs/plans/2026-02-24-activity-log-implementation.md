# Activity Log Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add an extensible activity logging system that captures auth events, admin actions, profile changes, and settings changes in a unified timeline displayed in the admin user detail panel.

**Architecture:** Single `activity_log` table in public schema. Postgres trigger on `auth.audit_log_entries` auto-copies auth events. `log_activity()` SECURITY DEFINER function for custom events. Existing `admin_get_user_activity` RPC rewritten to query the new table. TypeScript helper wraps the RPC call for server actions.

**Tech Stack:** PostgreSQL (Supabase), Next.js server actions, TypeScript, React (lucide-react icons)

**Design doc:** `docs/plans/2026-02-24-activity-log-design.md`

---

### Task 1: Database Migration

**Files:**
- Create: `supabase/migrations/<timestamp>_create_activity_log.sql` (use `npx supabase migration new create_activity_log`)

**Step 1: Create the migration file**

Run: `npx supabase migration new create_activity_log`

This creates `supabase/migrations/<timestamp>_create_activity_log.sql`. Write the following SQL into it:

```sql
-- =============================================================
-- Activity Log: extensible event tracking
-- =============================================================

-- 1. Table
CREATE TABLE public.activity_log (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_id     uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  category     text NOT NULL,
  action       text NOT NULL,
  description  text,
  target_type  text,
  metadata     jsonb DEFAULT '{}'::jsonb,
  ip_address   inet,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- 2. Indexes
CREATE INDEX idx_activity_log_user_created ON public.activity_log (user_id, created_at DESC);
CREATE INDEX idx_activity_log_category_created ON public.activity_log (category, created_at DESC);
CREATE INDEX idx_activity_log_actor_created ON public.activity_log (actor_id, created_at DESC);

-- 3. RLS
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;

-- Admin read-only
CREATE POLICY "Admins can view all activity"
  ON public.activity_log FOR SELECT
  USING (public.is_admin());

-- No direct insert/update/delete policies — all inserts go through
-- log_activity() (SECURITY DEFINER) or the auth trigger.

-- 4. log_activity() function
CREATE OR REPLACE FUNCTION public.log_activity(
  p_user_id     uuid,
  p_actor_id    uuid,
  p_category    text,
  p_action      text,
  p_description text DEFAULT NULL,
  p_target_type text DEFAULT NULL,
  p_metadata    jsonb DEFAULT '{}'::jsonb,
  p_ip_address  inet DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Validate caller is authenticated
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Validate caller is either the target user or an admin
  IF auth.uid() != p_user_id AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  INSERT INTO public.activity_log (user_id, actor_id, category, action, description, target_type, metadata, ip_address)
  VALUES (p_user_id, p_actor_id, p_category, p_action, p_description, p_target_type, p_metadata, p_ip_address);
END;
$$;

-- 5. Trigger: auto-copy auth events from audit_log_entries
CREATE OR REPLACE FUNCTION public.handle_auth_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Skip events without a user (system events)
  IF NEW.actor_id IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.activity_log (user_id, actor_id, category, action, description, target_type, ip_address, created_at)
  VALUES (
    NEW.actor_id,
    NEW.actor_id,
    'auth',
    NEW.action::text,
    CASE NEW.action::text
      WHEN 'login' THEN 'Signed in'
      WHEN 'logout' THEN 'Signed out'
      WHEN 'user_signedup' THEN 'Account created'
      WHEN 'token_refreshed' THEN 'Session refreshed'
      WHEN 'user_updated' THEN 'Account updated'
      WHEN 'password_recovery' THEN 'Password reset requested'
      ELSE NEW.action::text
    END,
    NULL,
    NEW.ip::inet,
    NEW.created_at
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_audit_log_insert
  AFTER INSERT ON auth.audit_log_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_auth_activity();

-- 6. Backfill existing auth events
INSERT INTO public.activity_log (user_id, actor_id, category, action, description, target_type, ip_address, created_at)
SELECT
  aal.actor_id,
  aal.actor_id,
  'auth',
  aal.action::text,
  CASE aal.action::text
    WHEN 'login' THEN 'Signed in'
    WHEN 'logout' THEN 'Signed out'
    WHEN 'user_signedup' THEN 'Account created'
    WHEN 'token_refreshed' THEN 'Session refreshed'
    WHEN 'user_updated' THEN 'Account updated'
    WHEN 'password_recovery' THEN 'Password reset requested'
    ELSE aal.action::text
  END,
  NULL,
  aal.ip::inet,
  aal.created_at
FROM auth.audit_log_entries aal
WHERE aal.actor_id IS NOT NULL;

-- 7. Replace admin_get_user_activity to query activity_log
CREATE OR REPLACE FUNCTION public.admin_get_user_activity(
  target_user_id uuid,
  activity_limit int DEFAULT 20,
  activity_offset int DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  created_at timestamptz,
  category text,
  action text,
  description text,
  target_type text,
  metadata jsonb,
  ip_address text,
  actor_id uuid,
  actor_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: admin access required';
  END IF;

  RETURN QUERY
  SELECT
    al.id,
    al.created_at,
    al.category,
    al.action,
    al.description,
    al.target_type,
    al.metadata,
    al.ip_address::text,
    al.actor_id,
    CASE
      WHEN al.actor_id IS NOT NULL AND al.actor_id != target_user_id
      THEN COALESCE(
        NULLIF(CONCAT_WS(' ', p.first_name, p.last_name), ''),
        'Unknown'
      )
      ELSE NULL
    END AS actor_name
  FROM public.activity_log al
  LEFT JOIN public.profiles p ON p.id = al.actor_id
  WHERE al.user_id = target_user_id
  ORDER BY al.created_at DESC
  LIMIT activity_limit
  OFFSET activity_offset;
END;
$$;
```

**Step 2: Apply the migration**

Run: `npx supabase db push --local`

Expected: Migration applies successfully with no errors.

**Step 3: Verify the table and trigger exist**

Run: `npx supabase db push --local` (should say "no new migrations")

Verify in Supabase Studio (http://127.0.0.1:54323) that:
- `activity_log` table exists with correct columns
- Existing auth events are backfilled

**Step 4: Commit**

```bash
git add supabase/migrations/*_create_activity_log.sql
git commit -m "feat(activity): create activity_log table, trigger, and log_activity function"
```

---

### Task 2: TypeScript Types and Helper

**Files:**
- Modify: `src/features/admin/types.ts` — update `UserActivity` interface
- Create: `src/features/activity/helpers.ts` — `logActivity()` wrapper

**Step 1: Update UserActivity interface**

In `src/features/admin/types.ts`, replace the existing `UserActivity` interface:

```typescript
// BEFORE:
export interface UserActivity {
  id: string;
  created_at: string;
  ip_address: string | null;
  action: string;
}

// AFTER:
export interface UserActivity {
  id: string;
  created_at: string;
  category: string;
  action: string;
  description: string | null;
  target_type: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  actor_id: string | null;
  actor_name: string | null;
}
```

**Step 2: Create the activity helper**

Create `src/features/activity/helpers.ts`:

```typescript
import type { SupabaseClient } from "@supabase/supabase-js";

interface LogActivityParams {
  userId: string;
  actorId: string;
  category: string;
  action: string;
  description: string;
  targetType?: string | null;
  metadata?: Record<string, unknown>;
}

export async function logActivity(
  supabase: SupabaseClient,
  params: LogActivityParams
) {
  const { error } = await supabase.rpc("log_activity", {
    p_user_id: params.userId,
    p_actor_id: params.actorId,
    p_category: params.category,
    p_action: params.action,
    p_description: params.description,
    p_target_type: params.targetType ?? null,
    p_metadata: params.metadata ?? {},
    p_ip_address: null,
  });

  if (error) {
    console.error("Failed to log activity:", error.message);
  }
}
```

**Step 3: Commit**

```bash
git add src/features/admin/types.ts src/features/activity/helpers.ts
git commit -m "feat(activity): add updated UserActivity type and logActivity helper"
```

---

### Task 3: Instrument Admin Actions

**Files:**
- Modify: `src/features/admin/actions.ts`

Add `logActivity()` calls to each admin action. Import at the top of the file:

```typescript
import { logActivity } from "@/features/activity/helpers";
```

**Step 1: Add logging to `updateUserRole`**

After the successful `.update()` call (before `revalidatePath`), fetch the old role and log:

```typescript
export async function updateUserRole(userId: string, role: UserRole) {
  if (role !== "admin" && role !== "user") {
    return { error: "Invalid role" };
  }

  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user?.id === userId && role !== "admin") {
    return { error: "You cannot remove your own admin role" };
  }

  // Fetch current role for change detection
  const { data: currentProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();

  const { error } = await supabase
    .from("profiles")
    .update({ role })
    .eq("id", userId);

  if (error) {
    return { error: error.message };
  }

  const oldRole = currentProfile?.role ?? "unknown";
  await logActivity(supabase, {
    userId,
    actorId: user!.id,
    category: "admin",
    action: "role_changed",
    description: `Role changed from ${oldRole} to ${role}`,
    targetType: "user",
    metadata: { old_role: oldRole, new_role: role },
  });

  revalidatePath("/admin/users");
  return { error: null };
}
```

**Step 2: Add logging to `suspendUser`**

After the successful `.update()` call:

```typescript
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

  await logActivity(supabase, {
    userId,
    actorId: user!.id,
    category: "admin",
    action: "suspended",
    description: `User suspended${reason ? ": " + reason : ""}`,
    targetType: "user",
    metadata: { reason: reason || null },
  });

  revalidatePath("/admin/users");
  return { error: null };
}
```

**Step 3: Add logging to `unsuspendUser`**

After the successful `.update()` call:

```typescript
export async function unsuspendUser(userId: string) {
  await requireAdmin();
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  const { error } = await supabase
    .from("profiles")
    .update({ status: "active", suspended_reason: null })
    .eq("id", userId);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId,
    actorId: user!.id,
    category: "admin",
    action: "unsuspended",
    description: "User unsuspended",
    targetType: "user",
  });

  revalidatePath("/admin/users");
  return { error: null };
}
```

**Step 4: Add logging to `deleteUser`**

Before the actual deletion, log to the admin's own timeline (since the target user's records will be cascade-deleted):

```typescript
export async function deleteUser(userId: string) {
  await requireAdmin();
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (user?.id === userId) {
    return { error: "You cannot delete yourself" };
  }

  // Capture target user info before deletion
  const { data: targetProfile } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", userId)
    .single();
  const targetName = [targetProfile?.first_name, targetProfile?.last_name]
    .filter(Boolean).join(" ") || "Unknown";

  // Log to admin's timeline (target user records will be cascade-deleted)
  await logActivity(supabase, {
    userId: user!.id,
    actorId: user!.id,
    category: "admin",
    action: "deleted",
    description: `Deleted user ${targetName}`,
    targetType: "user",
    metadata: { deleted_user_id: userId, deleted_user_name: targetName },
  });

  // Use service role client to delete from auth.users (cascades to profiles)
  const serviceClient = createServiceClient();
  const { error } = await serviceClient.auth.admin.deleteUser(userId);

  if (error) return { error: error.message };

  revalidatePath("/admin/users");
  return { error: null };
}
```

**Step 5: Add logging to `resetUserPassword`**

After the successful password reset email send:

```typescript
export async function resetUserPassword(userId: string) {
  await requireAdmin();

  const serviceClient = createServiceClient();
  const { data: userData, error: fetchError } = await serviceClient.auth.admin.getUserById(userId);

  if (fetchError || !userData.user?.email) {
    return { error: "Could not find user email" };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { error } = await supabase.auth.resetPasswordForEmail(userData.user.email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/reset-password`,
  });

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId,
    actorId: user!.id,
    category: "admin",
    action: "password_reset",
    description: "Password reset sent by admin",
    targetType: "user",
  });

  return { error: null };
}
```

**Step 6: Add logging to `updateUserProfile`**

After the successful `.update()` call:

```typescript
export async function updateUserProfile(
  userId: string,
  data: { first_name?: string; last_name?: string; role?: UserRole }
) {
  await requireAdmin();
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (user?.id === userId && data.role && data.role !== "admin") {
    return { error: "You cannot remove your own admin role" };
  }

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

  await logActivity(supabase, {
    userId,
    actorId: user!.id,
    category: "admin",
    action: "profile_edited",
    description: "Profile edited by admin",
    targetType: "user",
    metadata: updateData,
  });

  revalidatePath("/admin/users");
  return { error: null };
}
```

**Step 7: Add logging to `updateAppSettings`**

After the successful upsert, log each changed setting:

```typescript
export async function updateAppSettings(
  settings: Record<string, unknown>
): Promise<{ error: string | null }> {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const validKeys = Object.keys(APP_SETTINGS_DEFAULTS);
  const entries = Object.entries(settings).filter(([key]) =>
    validKeys.includes(key)
  );

  if (entries.length === 0) {
    return { error: "No valid settings provided" };
  }

  const { error } = await supabase.from("app_settings").upsert(
    entries.map(([key, value]) => ({
      key,
      value,
      updated_by: user.id,
    })),
    { onConflict: "key" }
  );

  if (error) {
    return { error: "Failed to update settings" };
  }

  for (const [key, value] of entries) {
    await logActivity(supabase, {
      userId: user.id,
      actorId: user.id,
      category: "settings",
      action: "setting_updated",
      description: `Setting "${key}" updated`,
      targetType: "setting",
      metadata: { key, value },
    });
  }

  revalidatePath("/admin/settings", "layout");
  return { error: null };
}
```

**Step 8: Commit**

```bash
git add src/features/admin/actions.ts
git commit -m "feat(activity): add activity logging to all admin actions"
```

---

### Task 4: Instrument Settings Actions (User Self-Service)

**Files:**
- Modify: `src/features/settings/actions.ts`

Import at the top:

```typescript
import { logActivity } from "@/features/activity/helpers";
```

**Step 1: Add logging to `updateProfile`**

Fetch the current profile before updating, then log name/avatar changes after success.

After `if (!user) { return { error: "Not authenticated" }; }`, add:

```typescript
  // Fetch current profile for change detection
  const { data: currentProfile } = await supabase
    .from("profiles")
    .select("first_name, last_name, avatar_url")
    .eq("id", user.id)
    .single();
```

Then at the end, replace the success return block. After `const { error } = await supabase.from("profiles").update(updateData).eq("id", user.id);` and the error check, replace the remaining code with:

```typescript
  // Log profile changes
  if (currentProfile) {
    const nameChanged =
      currentProfile.first_name !== firstName ||
      currentProfile.last_name !== lastName;

    if (nameChanged) {
      await logActivity(supabase, {
        userId: user.id,
        actorId: user.id,
        category: "profile",
        action: "name_changed",
        description: "Name updated",
        targetType: "profile",
        metadata: {
          old_first_name: currentProfile.first_name,
          old_last_name: currentProfile.last_name,
          new_first_name: firstName,
          new_last_name: lastName,
        },
      });
    }

    if (avatarUrl !== undefined) {
      await logActivity(supabase, {
        userId: user.id,
        actorId: user.id,
        category: "profile",
        action: "avatar_changed",
        description: "Avatar updated",
        targetType: "profile",
      });
    }
  }

  revalidatePath("/settings", "layout");
  return { success: true };
```

**Step 2: Commit**

```bash
git add src/features/settings/actions.ts
git commit -m "feat(activity): add activity logging to profile updates"
```

---

### Task 5: Update Activity Log UI

**Files:**
- Modify: `src/app/(dashboard)/admin/users/user-detail-panel.tsx`

**Step 1: Update imports**

Add icon imports at the top of the file. Replace the existing lucide-react import:

```typescript
import { Ban, ShieldOff, KeyRound, Trash2, Pencil, Copy, Check, Loader2, X, LogIn, Shield, UserPen, Settings, Activity } from "lucide-react";
```

**Step 2: Replace the `ActivityItem` component**

Replace the existing `ActivityItem` function (the one with `actionLabels` mapping) with:

```typescript
function getCategoryIcon(category: string) {
  switch (category) {
    case "auth": return LogIn;
    case "admin": return Shield;
    case "profile": return UserPen;
    case "settings": return Settings;
    default: return Activity;
  }
}

function ActivityItem({ activity }: { activity: UserActivity }) {
  const Icon = getCategoryIcon(activity.category);

  return (
    <div className="flex items-start gap-3 py-2">
      <div className="mt-0.5 shrink-0 rounded-full bg-muted p-1.5">
        <Icon className="size-3 text-muted-foreground" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm">{activity.description || activity.action}</p>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <RelativeTime date={activity.created_at} />
          {activity.actor_name && (
            <span>by {activity.actor_name}</span>
          )}
          {activity.ip_address && (
            <span className="hidden sm:inline">{activity.ip_address}</span>
          )}
        </div>
      </div>
    </div>
  );
}
```

**Step 3: Commit**

```bash
git add src/app/(dashboard)/admin/users/user-detail-panel.tsx
git commit -m "feat(activity): enhance activity log UI with icons and actor info"
```

---

### Task 6: Verify End-to-End

**Step 1: Reset and restart local Supabase**

Run: `npx supabase db reset --local`

This applies all migrations fresh including the new one, and runs `seed.sql`.

**Step 2: Start the dev server**

Run: `npm run dev`

**Step 3: Manual verification checklist**

1. Sign in as admin (`admin@app.com` / `123123123`)
2. Go to Admin > Users
3. Click on a user — the activity log should show backfilled auth events with the new icon format
4. Perform admin actions and verify they appear in the activity log:
   - Edit a user's name → "Profile edited by admin" with shield icon
   - Change a user's role → "Role changed from user to admin" with shield icon
   - Suspend a user → "User suspended" with shield icon
   - Unsuspend the user → "User unsuspended" with shield icon
   - Reset a user's password → "Password reset sent by admin" with shield icon
5. Sign in as the target user and update their profile:
   - Change name → "Name updated" appears with user icon in admin view
   - Change avatar → "Avatar updated" appears with user icon
6. Sign out and sign back in → "Signed in" with lock icon
7. Verify "Load more" pagination still works

**Step 4: Final commit (if any fixes needed)**

```bash
git add -A
git commit -m "fix(activity): adjustments from end-to-end verification"
```

---

### Notes

- **Delete events:** When a user is deleted, the `ON DELETE CASCADE` removes their activity_log entries. Delete events are logged to the admin's own timeline so there's a record of who performed the deletion.
- **token_refreshed events:** These fire frequently and may create noise. If they become problematic, add `AND NEW.action::text != 'token_refreshed'` to the trigger's IF condition.
- **Extensibility:** To add new event types in the future, just call `logActivity()` from the relevant server action with a new category/action. No schema changes needed.
