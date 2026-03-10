# Settings Page Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a settings page with profile (avatar upload), password change, appearance (theme), and notification preferences.

**Architecture:** URL-based routing under `/settings` with a shared layout containing vertical nav. Server actions for mutations, server components for data fetching, client components for forms. Avatar upload via Supabase Storage.

**Tech Stack:** Next.js 16 App Router, Supabase (Auth + Storage + Postgres), ShadCN UI, Tailwind v4, next-themes, Sonner toasts.

**Design doc:** `docs/plans/2026-02-22-settings-page-design.md`

---

### Task 1: Database Migration — Add notification_preferences column

**Files:**
- Create: `supabase/migrations/<timestamp>_add_notification_preferences.sql`

**Step 1: Create the migration file**

```bash
npx supabase migration new add_notification_preferences
```

**Step 2: Write the migration**

```sql
ALTER TABLE public.profiles
ADD COLUMN notification_preferences JSONB
DEFAULT '{"product_updates": true, "marketing": true, "security_alerts": true}'::jsonb;
```

**Step 3: Apply migration locally**

```bash
npx supabase db push --local
```

Expected: Migration applies successfully.

**Step 4: Verify the column exists**

Query via Supabase Studio (http://127.0.0.1:54323) or:

```bash
npx supabase db dump --local --schema public | grep notification_preferences
```

**Step 5: Commit**

```bash
git add supabase/migrations/
git commit -m "migration: add notification_preferences JSONB to profiles"
```

---

### Task 2: Supabase Storage — Create avatars bucket

**Files:**
- Create: `supabase/migrations/<timestamp>_create_avatars_bucket.sql`

**Step 1: Create the migration file**

```bash
npx supabase migration new create_avatars_bucket
```

**Step 2: Write the migration**

```sql
-- Create avatars bucket (public so avatar URLs are accessible)
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true);

-- Allow authenticated users to upload their own avatar
CREATE POLICY "Users can upload own avatar"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow authenticated users to update (overwrite) their own avatar
CREATE POLICY "Users can update own avatar"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow authenticated users to delete their own avatar
CREATE POLICY "Users can delete own avatar"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow anyone to view avatars (public bucket)
CREATE POLICY "Anyone can view avatars"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'avatars');
```

**Step 3: Apply migration locally**

```bash
npx supabase db push --local
```

**Step 4: Verify bucket exists**

Open Supabase Studio at http://127.0.0.1:54323 → Storage → should see "avatars" bucket.

**Step 5: Commit**

```bash
git add supabase/migrations/
git commit -m "migration: create avatars storage bucket with RLS policies"
```

---

### Task 3: Install ShadCN switch component

**Step 1: Install the component**

```bash
npx shadcn@latest add switch
```

Expected: Creates `src/components/ui/switch.tsx`.

**Step 2: Commit**

```bash
git add src/components/ui/switch.tsx
git commit -m "chore: add ShadCN switch component"
```

---

### Task 4: Settings server actions

**Files:**
- Create: `src/features/settings/actions.ts`

**Step 1: Create the server actions file**

Reference patterns from `src/features/auth/actions.ts`. All actions use `createClient` from `@/lib/supabase/server`.

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function updateProfile(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const firstName = formData.get("first_name") as string;
  const lastName = formData.get("last_name") as string;
  const avatarFile = formData.get("avatar") as File | null;

  let avatarUrl: string | undefined;

  // Handle avatar upload if a file was provided
  if (avatarFile && avatarFile.size > 0) {
    // Validate file type
    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
    if (!allowedTypes.includes(avatarFile.type)) {
      return { error: "Avatar must be a PNG, JPEG, or WebP image" };
    }

    // Validate file size (2MB)
    if (avatarFile.size > 2 * 1024 * 1024) {
      return { error: "Avatar must be less than 2MB" };
    }

    const ext = avatarFile.name.split(".").pop() || "jpg";
    const filePath = `${user.id}/avatar.${ext}`;

    // Delete existing avatar files for this user (clean up old extensions)
    const { data: existingFiles } = await supabase.storage
      .from("avatars")
      .list(user.id);

    if (existingFiles && existingFiles.length > 0) {
      const filesToDelete = existingFiles.map((f) => `${user.id}/${f.name}`);
      await supabase.storage.from("avatars").remove(filesToDelete);
    }

    // Upload new avatar
    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, avatarFile, { upsert: true });

    if (uploadError) {
      return { error: "Failed to upload avatar" };
    }

    // Get public URL
    const {
      data: { publicUrl },
    } = supabase.storage.from("avatars").getPublicUrl(filePath);

    avatarUrl = publicUrl;
  }

  // Update profile
  const updateData: Record<string, string> = {
    first_name: firstName,
    last_name: lastName,
  };

  if (avatarUrl !== undefined) {
    updateData.avatar_url = avatarUrl;
  }

  const { error } = await supabase
    .from("profiles")
    .update(updateData)
    .eq("id", user.id);

  if (error) {
    return { error: "Failed to update profile" };
  }

  revalidatePath("/settings", "layout");
  return { success: true };
}

export async function updatePassword(formData: FormData) {
  const supabase = await createClient();

  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirm_password") as string;

  if (!password || password.length < 8) {
    return { error: "Password must be at least 8 characters" };
  }

  if (password !== confirmPassword) {
    return { error: "Passwords do not match" };
  }

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}

export async function updateNotificationPreferences(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const preferences = {
    product_updates: formData.get("product_updates") === "true",
    marketing: formData.get("marketing") === "true",
    security_alerts: true, // Always on
  };

  const { error } = await supabase
    .from("profiles")
    .update({ notification_preferences: preferences })
    .eq("id", user.id);

  if (error) {
    return { error: "Failed to update notification preferences" };
  }

  revalidatePath("/settings/notifications", "layout");
  return { success: true };
}
```

**Step 2: Commit**

```bash
git add src/features/settings/actions.ts
git commit -m "feat: add settings server actions (profile, password, notifications)"
```

---

### Task 5: Settings nav component

**Files:**
- Create: `src/features/settings/components/settings-nav.tsx`

**Step 1: Create the nav component**

Client component using `usePathname` to highlight active item.

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { User, Lock, Palette, Bell } from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { title: "Profile", href: "/settings", icon: User },
  { title: "Password", href: "/settings/password", icon: Lock },
  { title: "Appearance", href: "/settings/appearance", icon: Palette },
  { title: "Notifications", href: "/settings/notifications", icon: Bell },
];

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1">
      {navItems.map((item) => {
        const isActive =
          item.href === "/settings"
            ? pathname === "/settings"
            : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <item.icon className="size-4" />
            {item.title}
          </Link>
        );
      })}
    </nav>
  );
}
```

**Step 2: Commit**

```bash
git add src/features/settings/components/settings-nav.tsx
git commit -m "feat: add settings vertical nav component"
```

---

### Task 6: Settings layout

**Files:**
- Create: `src/app/(dashboard)/settings/layout.tsx`

**Step 1: Create the settings layout**

Server component wrapping the vertical nav + content area.

```tsx
import { SettingsNav } from "@/features/settings/components/settings-nav";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">
          Manage your account and preferences.
        </p>
      </div>
      <div className="flex flex-col gap-8 md:flex-row">
        <aside className="md:w-48 lg:w-56 shrink-0">
          <SettingsNav />
        </aside>
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/(dashboard)/settings/layout.tsx
git commit -m "feat: add settings layout with vertical nav"
```

---

### Task 7: Profile form component

**Files:**
- Create: `src/features/settings/components/profile-form.tsx`

**Step 1: Create the profile form**

Client component with avatar preview, file upload, name fields, and dirty tracking.

```tsx
"use client";

import { useRef, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfile } from "@/features/settings/actions";
import { toast } from "sonner";

interface ProfileFormProps {
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

export function ProfileForm({
  email,
  firstName,
  lastName,
  avatarUrl,
}: ProfileFormProps) {
  const [preview, setPreview] = useState<string | null>(avatarUrl);
  const [pending, setPending] = useState(false);
  const [currentFirstName, setCurrentFirstName] = useState(firstName);
  const [currentLastName, setCurrentLastName] = useState(lastName);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isDirty =
    currentFirstName !== firstName ||
    currentLastName !== lastName ||
    selectedFile !== null;

  const initials =
    [currentFirstName, currentLastName]
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "U";

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    const url = URL.createObjectURL(file);
    setPreview(url);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);

    const formData = new FormData(e.currentTarget);
    if (selectedFile) {
      formData.set("avatar", selectedFile);
    }

    const result = await updateProfile(formData);

    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Profile updated");
      setSelectedFile(null);
    }

    setPending(false);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>
        <CardDescription>Your personal information.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Avatar */}
          <div className="flex items-center gap-4">
            <Avatar className="size-16">
              {preview && <AvatarImage src={preview} alt="Avatar" />}
              <AvatarFallback className="text-lg">{initials}</AvatarFallback>
            </Avatar>
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Change avatar
              </Button>
              <p className="mt-1 text-xs text-muted-foreground">
                PNG, JPEG, or WebP. Max 2MB.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                name="avatar"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          {/* Name fields */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="first_name">First name</Label>
              <Input
                id="first_name"
                name="first_name"
                value={currentFirstName}
                onChange={(e) => setCurrentFirstName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="last_name">Last name</Label>
              <Input
                id="last_name"
                name="last_name"
                value={currentLastName}
                onChange={(e) => setCurrentLastName(e.target.value)}
              />
            </div>
          </div>

          {/* Email (read-only) */}
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={email} disabled />
            <p className="text-xs text-muted-foreground">
              Contact support to change your email address.
            </p>
          </div>

          {/* Submit */}
          <div className="flex justify-end">
            <Button type="submit" disabled={!isDirty || pending}>
              {pending ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Commit**

```bash
git add src/features/settings/components/profile-form.tsx
git commit -m "feat: add profile form with avatar upload"
```

---

### Task 8: Profile settings page

**Files:**
- Create: `src/app/(dashboard)/settings/page.tsx`

**Step 1: Create the profile page**

Server component that fetches user data and renders ProfileForm.

```tsx
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ProfileForm } from "@/features/settings/components/profile-form";

export default async function SettingsProfilePage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name, avatar_url")
    .eq("id", user.id)
    .single();

  return (
    <ProfileForm
      email={user.email ?? ""}
      firstName={profile?.first_name ?? ""}
      lastName={profile?.last_name ?? ""}
      avatarUrl={profile?.avatar_url ?? null}
    />
  );
}
```

**Step 2: Verify by running dev server**

```bash
npm run dev
```

Navigate to http://localhost:3000/settings — should see the settings layout with vertical nav and profile form.

**Step 3: Commit**

```bash
git add src/app/(dashboard)/settings/page.tsx
git commit -m "feat: add settings profile page"
```

---

### Task 9: Password form component + page

**Files:**
- Create: `src/features/settings/components/password-form.tsx`
- Create: `src/app/(dashboard)/settings/password/page.tsx`

**Step 1: Create the password form**

```tsx
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updatePassword } from "@/features/settings/actions";
import { toast } from "sonner";

export function PasswordForm() {
  const [pending, setPending] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const isValid = password.length >= 8 && password === confirmPassword;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);

    const formData = new FormData(e.currentTarget);
    const result = await updatePassword(formData);

    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Password updated");
      setPassword("");
      setConfirmPassword("");
    }

    setPending(false);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Password</CardTitle>
        <CardDescription>Change your password.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="password">New password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm_password">Confirm password</Label>
            <Input
              id="confirm_password"
              name="confirm_password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            {confirmPassword && password !== confirmPassword && (
              <p className="text-sm text-destructive">
                Passwords do not match
              </p>
            )}
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={!isValid || pending}>
              {pending ? "Updating..." : "Update password"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Create the password page**

```tsx
import { PasswordForm } from "@/features/settings/components/password-form";

export default function SettingsPasswordPage() {
  return <PasswordForm />;
}
```

**Step 3: Commit**

```bash
git add src/features/settings/components/password-form.tsx src/app/(dashboard)/settings/password/page.tsx
git commit -m "feat: add password change settings page"
```

---

### Task 10: Appearance form component + page

**Files:**
- Create: `src/features/settings/components/appearance-form.tsx`
- Create: `src/app/(dashboard)/settings/appearance/page.tsx`

**Step 1: Create the appearance form**

Client component using `next-themes`. Three visual cards for Light, Dark, System.

```tsx
"use client";

import { useTheme } from "next-themes";
import { Sun, Moon, Monitor } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

const themes = [
  {
    value: "light",
    label: "Light",
    icon: Sun,
    description: "Light background with dark text",
  },
  {
    value: "dark",
    label: "Dark",
    icon: Moon,
    description: "Dark background with light text",
  },
  {
    value: "system",
    label: "System",
    icon: Monitor,
    description: "Follows your operating system setting",
  },
];

export function AppearanceForm() {
  const { theme, setTheme } = useTheme();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>
          Choose how the app looks for you.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 sm:grid-cols-3">
          {themes.map((t) => (
            <button
              key={t.value}
              onClick={() => setTheme(t.value)}
              className={cn(
                "flex flex-col items-center gap-2 rounded-lg border-2 p-4 transition-colors hover:bg-accent",
                theme === t.value
                  ? "border-primary bg-accent"
                  : "border-transparent"
              )}
            >
              <t.icon className="size-6" />
              <span className="text-sm font-medium">{t.label}</span>
              <span className="text-xs text-muted-foreground text-center">
                {t.description}
              </span>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Create the appearance page**

```tsx
import { AppearanceForm } from "@/features/settings/components/appearance-form";

export default function SettingsAppearancePage() {
  return <AppearanceForm />;
}
```

**Step 3: Commit**

```bash
git add src/features/settings/components/appearance-form.tsx src/app/(dashboard)/settings/appearance/page.tsx
git commit -m "feat: add appearance settings page with theme picker"
```

---

### Task 11: Notification form component + page

**Files:**
- Create: `src/features/settings/components/notification-form.tsx`
- Create: `src/app/(dashboard)/settings/notifications/page.tsx`

**Step 1: Create the notification form**

Client component with switch toggles that auto-save.

```tsx
"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { updateNotificationPreferences } from "@/features/settings/actions";
import { toast } from "sonner";

interface NotificationPreferences {
  product_updates: boolean;
  marketing: boolean;
  security_alerts: boolean;
}

interface NotificationFormProps {
  preferences: NotificationPreferences;
}

const notificationOptions = [
  {
    key: "product_updates" as const,
    label: "Product updates",
    description: "New features, improvements, and changelog updates.",
    disabled: false,
  },
  {
    key: "marketing" as const,
    label: "Marketing",
    description: "Newsletters, promotions, and special offers.",
    disabled: false,
  },
  {
    key: "security_alerts" as const,
    label: "Security alerts",
    description: "Sign-in from new devices and password changes.",
    disabled: true, // Always on
  },
];

export function NotificationForm({ preferences }: NotificationFormProps) {
  const [prefs, setPrefs] = useState(preferences);
  const [saving, setSaving] = useState<string | null>(null);

  async function handleToggle(key: keyof NotificationPreferences) {
    if (key === "security_alerts") return;

    const updated = { ...prefs, [key]: !prefs[key] };
    setPrefs(updated);
    setSaving(key);

    const formData = new FormData();
    formData.set("product_updates", String(updated.product_updates));
    formData.set("marketing", String(updated.marketing));

    const result = await updateNotificationPreferences(formData);

    if (result.error) {
      toast.error(result.error);
      setPrefs(prefs); // Revert on error
    } else {
      toast.success("Preferences updated");
    }

    setSaving(null);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notifications</CardTitle>
        <CardDescription>
          Choose which emails you want to receive.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {notificationOptions.map((option) => (
            <div
              key={option.key}
              className="flex items-center justify-between gap-4"
            >
              <div className="space-y-0.5">
                <Label htmlFor={option.key}>{option.label}</Label>
                <p className="text-xs text-muted-foreground">
                  {option.description}
                </p>
              </div>
              <Switch
                id={option.key}
                checked={prefs[option.key]}
                onCheckedChange={() => handleToggle(option.key)}
                disabled={option.disabled || saving === option.key}
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Create the notifications page**

Server component that fetches notification preferences.

```tsx
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { NotificationForm } from "@/features/settings/components/notification-form";

export default async function SettingsNotificationsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("notification_preferences")
    .eq("id", user.id)
    .single();

  const defaults = {
    product_updates: true,
    marketing: true,
    security_alerts: true,
  };

  const preferences = profile?.notification_preferences
    ? { ...defaults, ...profile.notification_preferences }
    : defaults;

  return <NotificationForm preferences={preferences} />;
}
```

**Step 3: Commit**

```bash
git add src/features/settings/components/notification-form.tsx src/app/(dashboard)/settings/notifications/page.tsx
git commit -m "feat: add notification preferences settings page"
```

---

### Task 12: Add Settings to sidebar navigation

**Files:**
- Modify: `src/components/app-sidebar.tsx`

**Step 1: Add Settings to the navItems array**

In `src/components/app-sidebar.tsx`, add Settings to the `navItems` array:

```ts
const navItems = [
  {
    title: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    title: "Settings",
    href: "/settings",
    icon: Settings,
  },
];
```

`Settings` icon is already imported from lucide-react in this file.

**Step 2: Commit**

```bash
git add src/components/app-sidebar.tsx
git commit -m "feat: add settings to sidebar navigation"
```

---

### Task 13: Manual testing & polish

**Step 1: Start dev server and Supabase**

```bash
npx supabase start
npm run dev
```

**Step 2: Test each settings section**

Navigate to http://localhost:3000/settings and verify:

1. **Profile:** Name fields pre-filled, avatar shows initials fallback, upload works, save button disables when clean, success toast on save
2. **Password:** Validation messages show, password updates, form clears on success
3. **Appearance:** Theme cards render, clicking applies theme immediately, current theme highlighted
4. **Notifications:** Toggles reflect saved preferences, auto-save works, security toggle is disabled
5. **Navigation:** Vertical nav highlights correct item, all links work, mobile layout stacks
6. **Sidebar:** Settings appears in sidebar nav, settings link in user dropdown still works

**Step 3: Fix any issues found during testing**

**Step 4: Final commit if any fixes were needed**

```bash
git add -A
git commit -m "fix: settings page polish from manual testing"
```
