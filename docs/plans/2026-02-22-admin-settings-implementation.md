# Admin App Settings Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add app-level settings to the admin area with a key-value database table and three sub-pages (General, Branding, Features), mirroring the existing user settings sidebar-nav pattern.

**Architecture:** A new `app_settings` key-value table stores settings as JSONB values keyed by text identifiers. Admin settings pages follow the same layout pattern as user settings: a layout with sidebar nav (Select on mobile, links on desktop) wrapping sub-pages. Each sub-page is a server component that fetches settings, passes them to a client form, which calls a server action to upsert.

**Tech Stack:** Next.js App Router, Supabase Postgres (key-value table with RLS), ShadCN UI (Card, Input, Select, Switch, Label, Button), server actions.

---

### Task 1: Create `app_settings` database migration

**Files:**
- Create: `supabase/migrations/YYYYMMDDHHMMSS_create_app_settings.sql`

**Step 1: Create the migration file**

Run: `npx supabase migration new create_app_settings`

This generates a timestamped file in `supabase/migrations/`.

**Step 2: Write the migration SQL**

```sql
-- Create app_settings key-value table
CREATE TABLE public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '""'::jsonb,
  updated_at timestamptz DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

-- Enable RLS
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Only admins can read app settings
CREATE POLICY "Admins can read app_settings"
  ON public.app_settings FOR SELECT
  USING (public.is_admin());

-- Only admins can insert app settings
CREATE POLICY "Admins can insert app_settings"
  ON public.app_settings FOR INSERT
  WITH CHECK (public.is_admin());

-- Only admins can update app settings
CREATE POLICY "Admins can update app_settings"
  ON public.app_settings FOR UPDATE
  USING (public.is_admin());

-- Auto-update updated_at on change
CREATE TRIGGER set_app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();
```

**Step 3: Apply migration locally**

Run: `npx supabase db push --local`
Expected: Migration applied successfully.

**Step 4: Verify table exists**

Run: `npx supabase db reset` (or check Studio at http://127.0.0.1:54323)
Expected: `app_settings` table visible with RLS enabled.

**Step 5: Commit**

```bash
git add supabase/migrations/*_create_app_settings.sql
git commit -m "feat: add app_settings key-value table with admin RLS"
```

---

### Task 2: Add settings defaults and server actions

**Files:**
- Create: `src/features/admin/settings-defaults.ts`
- Modify: `src/features/admin/actions.ts`

**Step 1: Create settings defaults file**

Create `src/features/admin/settings-defaults.ts`:

```typescript
export const APP_SETTINGS_DEFAULTS: Record<string, unknown> = {
  // General
  app_name: "App Template",
  app_tagline: "",
  default_user_role: "user",
  maintenance_mode: false,
  // Branding
  logo_url: "",
  primary_color: "",
  footer_text: "",
  // Features
  allow_signups: true,
  enable_notifications: true,
  enable_avatars: true,
  require_email_verification: true,
};
```

**Step 2: Add `getAppSettings` server action**

Add to `src/features/admin/actions.ts`:

```typescript
import { APP_SETTINGS_DEFAULTS } from "./settings-defaults";

export async function getAppSettings(
  keys?: string[]
): Promise<Record<string, unknown>> {
  await requireAdmin();
  const supabase = await createClient();

  let query = supabase.from("app_settings").select("key, value");
  if (keys) {
    query = query.in("key", keys);
  }

  const { data, error } = await query;

  if (error) {
    return keys
      ? Object.fromEntries(keys.map((k) => [k, APP_SETTINGS_DEFAULTS[k]]))
      : { ...APP_SETTINGS_DEFAULTS };
  }

  const dbValues = Object.fromEntries(
    (data ?? []).map((row) => [row.key, row.value])
  );

  const relevantDefaults = keys
    ? Object.fromEntries(keys.map((k) => [k, APP_SETTINGS_DEFAULTS[k]]))
    : { ...APP_SETTINGS_DEFAULTS };

  return { ...relevantDefaults, ...dbValues };
}
```

**Step 3: Add `updateAppSettings` server action**

Add to `src/features/admin/actions.ts`:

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

  // Validate keys exist in defaults
  const validKeys = Object.keys(APP_SETTINGS_DEFAULTS);
  const entries = Object.entries(settings).filter(([key]) =>
    validKeys.includes(key)
  );

  if (entries.length === 0) {
    return { error: "No valid settings provided" };
  }

  // Upsert each setting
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

  revalidatePath("/admin/settings", "layout");
  return { error: null };
}
```

**Step 4: Commit**

```bash
git add src/features/admin/settings-defaults.ts src/features/admin/actions.ts
git commit -m "feat: add app settings defaults and server actions"
```

---

### Task 3: Create admin settings navigation component

**Files:**
- Create: `src/features/admin/components/admin-settings-nav.tsx`

**Step 1: Create the nav component**

Mirror `src/features/settings/components/settings-nav.tsx` exactly, but with admin settings items.

Create `src/features/admin/components/admin-settings-nav.tsx`:

```typescript
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Settings, Paintbrush, ToggleLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const navItems = [
  { title: "General", href: "/admin/settings", icon: Settings },
  { title: "Branding", href: "/admin/settings/branding", icon: Paintbrush },
  { title: "Features", href: "/admin/settings/features", icon: ToggleLeft },
];

export function AdminSettingsNav() {
  const pathname = usePathname();
  const router = useRouter();

  const activeItem =
    navItems.find((item) =>
      item.href === "/admin/settings"
        ? pathname === "/admin/settings"
        : pathname.startsWith(item.href)
    ) ?? navItems[0];

  return (
    <>
      {/* Mobile: dropdown select */}
      <div className="md:hidden">
        <Select
          value={activeItem.href}
          onValueChange={(value) => router.push(value)}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            position="popper"
            className="w-(--radix-select-trigger-width)"
          >
            {navItems.map((item) => (
              <SelectItem key={item.href} value={item.href}>
                <item.icon className="size-4" />
                {item.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Desktop: sidebar nav */}
      <nav className="hidden md:flex flex-col gap-1">
        {navItems.map((item) => {
          const isActive =
            item.href === "/admin/settings"
              ? pathname === "/admin/settings"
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
    </>
  );
}
```

**Step 2: Commit**

```bash
git add src/features/admin/components/admin-settings-nav.tsx
git commit -m "feat: add admin settings sidebar navigation component"
```

---

### Task 4: Create admin settings layout

**Files:**
- Create: `src/app/(dashboard)/admin/settings/layout.tsx`
- Modify: `src/app/(dashboard)/admin/settings/page.tsx` (replace placeholder)

**Step 1: Create settings layout**

Create `src/app/(dashboard)/admin/settings/layout.tsx`:

```typescript
import { AdminSettingsNav } from "@/features/admin/components/admin-settings-nav";

export default function AdminSettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">App Settings</h1>
        <p className="text-muted-foreground">
          Configure application-wide settings.
        </p>
      </div>
      <div className="flex flex-col gap-4 md:flex-row md:gap-8">
        <aside className="md:w-48 lg:w-56 shrink-0">
          <AdminSettingsNav />
        </aside>
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/(dashboard)/admin/settings/layout.tsx
git commit -m "feat: add admin settings layout with sidebar navigation"
```

---

### Task 5: Build General settings page and form

**Files:**
- Modify: `src/app/(dashboard)/admin/settings/page.tsx`
- Create: `src/features/admin/components/general-settings-form.tsx`

**Step 1: Create General settings form component**

Create `src/features/admin/components/general-settings-form.tsx`:

```typescript
"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateAppSettings } from "@/features/admin/actions";
import { toast } from "sonner";

interface GeneralSettingsFormProps {
  settings: {
    app_name: string;
    app_tagline: string;
    default_user_role: string;
    maintenance_mode: boolean;
  };
}

export function GeneralSettingsForm({ settings }: GeneralSettingsFormProps) {
  const [values, setValues] = useState(settings);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);

    const result = await updateAppSettings({
      app_name: values.app_name,
      app_tagline: values.app_tagline,
      default_user_role: values.default_user_role,
      maintenance_mode: values.maintenance_mode,
    });

    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Settings updated");
    }

    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit}>
      <Card>
        <CardHeader>
          <CardTitle className="hidden md:block">General</CardTitle>
          <CardDescription>
            App identity and default configuration.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="app_name">App name</Label>
              <Input
                id="app_name"
                value={values.app_name}
                onChange={(e) =>
                  setValues({ ...values, app_name: e.target.value })
                }
                placeholder="App Template"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="app_tagline">Tagline</Label>
              <Input
                id="app_tagline"
                value={values.app_tagline}
                onChange={(e) =>
                  setValues({ ...values, app_tagline: e.target.value })
                }
                placeholder="A short description of your app"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="default_user_role">Default role for new users</Label>
              <Select
                value={values.default_user_role}
                onValueChange={(value) =>
                  setValues({ ...values, default_user_role: value })
                }
              >
                <SelectTrigger id="default_user_role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Role assigned to new accounts on signup.
              </p>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <Label htmlFor="maintenance_mode">Maintenance mode</Label>
                <p className="text-xs text-muted-foreground">
                  Show a maintenance banner to non-admin users.
                </p>
              </div>
              <Switch
                id="maintenance_mode"
                checked={values.maintenance_mode}
                onCheckedChange={(checked) =>
                  setValues({ ...values, maintenance_mode: checked })
                }
              />
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
```

**Step 2: Replace the admin settings page**

Replace `src/app/(dashboard)/admin/settings/page.tsx` with:

```typescript
import { getAppSettings } from "@/features/admin/actions";
import { GeneralSettingsForm } from "@/features/admin/components/general-settings-form";

export default async function AdminSettingsPage() {
  const settings = await getAppSettings([
    "app_name",
    "app_tagline",
    "default_user_role",
    "maintenance_mode",
  ]);

  return (
    <GeneralSettingsForm
      settings={{
        app_name: settings.app_name as string,
        app_tagline: settings.app_tagline as string,
        default_user_role: settings.default_user_role as string,
        maintenance_mode: settings.maintenance_mode as boolean,
      }}
    />
  );
}
```

**Step 3: Commit**

```bash
git add src/app/(dashboard)/admin/settings/page.tsx src/features/admin/components/general-settings-form.tsx
git commit -m "feat: add general admin settings page with form"
```

---

### Task 6: Build Branding settings page and form

**Files:**
- Create: `src/app/(dashboard)/admin/settings/branding/page.tsx`
- Create: `src/features/admin/components/branding-settings-form.tsx`

**Step 1: Create Branding form component**

Create `src/features/admin/components/branding-settings-form.tsx`:

```typescript
"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { updateAppSettings } from "@/features/admin/actions";
import { toast } from "sonner";

interface BrandingSettingsFormProps {
  settings: {
    logo_url: string;
    primary_color: string;
    footer_text: string;
  };
}

export function BrandingSettingsForm({ settings }: BrandingSettingsFormProps) {
  const [values, setValues] = useState(settings);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);

    const result = await updateAppSettings({
      logo_url: values.logo_url,
      primary_color: values.primary_color,
      footer_text: values.footer_text,
    });

    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Branding updated");
    }

    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit}>
      <Card>
        <CardHeader>
          <CardTitle className="hidden md:block">Branding</CardTitle>
          <CardDescription>
            Customize the look and feel of your app.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="logo_url">Logo URL</Label>
              <Input
                id="logo_url"
                type="url"
                value={values.logo_url}
                onChange={(e) =>
                  setValues({ ...values, logo_url: e.target.value })
                }
                placeholder="https://example.com/logo.png"
              />
              <p className="text-xs text-muted-foreground">
                URL to your app logo. Leave blank to use the default.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="primary_color">Primary color</Label>
              <div className="flex items-center gap-3">
                <Input
                  id="primary_color"
                  type="text"
                  value={values.primary_color}
                  onChange={(e) =>
                    setValues({ ...values, primary_color: e.target.value })
                  }
                  placeholder="#000000"
                  className="flex-1"
                />
                {values.primary_color && (
                  <div
                    className="size-10 rounded-md border shrink-0"
                    style={{ backgroundColor: values.primary_color }}
                  />
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Hex color code. Leave blank to use the theme default.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="footer_text">Footer text</Label>
              <Input
                id="footer_text"
                value={values.footer_text}
                onChange={(e) =>
                  setValues({ ...values, footer_text: e.target.value })
                }
                placeholder="© 2026 Your Company"
              />
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
```

**Step 2: Create Branding page**

Create `src/app/(dashboard)/admin/settings/branding/page.tsx`:

```typescript
import { getAppSettings } from "@/features/admin/actions";
import { BrandingSettingsForm } from "@/features/admin/components/branding-settings-form";

export default async function AdminBrandingPage() {
  const settings = await getAppSettings([
    "logo_url",
    "primary_color",
    "footer_text",
  ]);

  return (
    <BrandingSettingsForm
      settings={{
        logo_url: settings.logo_url as string,
        primary_color: settings.primary_color as string,
        footer_text: settings.footer_text as string,
      }}
    />
  );
}
```

**Step 3: Commit**

```bash
git add src/app/(dashboard)/admin/settings/branding/page.tsx src/features/admin/components/branding-settings-form.tsx
git commit -m "feat: add branding admin settings page with form"
```

---

### Task 7: Build Features settings page and form

**Files:**
- Create: `src/app/(dashboard)/admin/settings/features/page.tsx`
- Create: `src/features/admin/components/feature-settings-form.tsx`

**Step 1: Create Features form component**

Create `src/features/admin/components/feature-settings-form.tsx`:

```typescript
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
import { updateAppSettings } from "@/features/admin/actions";
import { toast } from "sonner";

interface FeatureSettingsFormProps {
  settings: {
    allow_signups: boolean;
    enable_notifications: boolean;
    enable_avatars: boolean;
    require_email_verification: boolean;
  };
}

const featureOptions = [
  {
    key: "allow_signups" as const,
    label: "Allow new signups",
    description: "When disabled, new users cannot create accounts.",
  },
  {
    key: "enable_notifications" as const,
    label: "Email notifications",
    description: "Send email notifications to users for important events.",
  },
  {
    key: "enable_avatars" as const,
    label: "User avatars",
    description: "Allow users to upload profile pictures.",
  },
  {
    key: "require_email_verification" as const,
    label: "Require email verification",
    description: "New users must verify their email before accessing the app.",
  },
];

export function FeatureSettingsForm({ settings }: FeatureSettingsFormProps) {
  const [values, setValues] = useState(settings);
  const [saving, setSaving] = useState<string | null>(null);

  async function handleToggle(key: keyof typeof values) {
    const updated = { ...values, [key]: !values[key] };
    setValues(updated);
    setSaving(key);

    const result = await updateAppSettings({ [key]: updated[key] });

    if (result.error) {
      toast.error(result.error);
      setValues(values); // Revert on error
    } else {
      toast.success("Setting updated");
    }

    setSaving(null);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="hidden md:block">Features</CardTitle>
        <CardDescription>
          Toggle application features on or off.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {featureOptions.map((option) => (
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
                checked={values[option.key]}
                onCheckedChange={() => handleToggle(option.key)}
                disabled={saving === option.key}
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Create Features page**

Create `src/app/(dashboard)/admin/settings/features/page.tsx`:

```typescript
import { getAppSettings } from "@/features/admin/actions";
import { FeatureSettingsForm } from "@/features/admin/components/feature-settings-form";

export default async function AdminFeaturesPage() {
  const settings = await getAppSettings([
    "allow_signups",
    "enable_notifications",
    "enable_avatars",
    "require_email_verification",
  ]);

  return (
    <FeatureSettingsForm
      settings={{
        allow_signups: settings.allow_signups as boolean,
        enable_notifications: settings.enable_notifications as boolean,
        enable_avatars: settings.enable_avatars as boolean,
        require_email_verification:
          settings.require_email_verification as boolean,
      }}
    />
  );
}
```

**Step 3: Commit**

```bash
git add src/app/(dashboard)/admin/settings/features/page.tsx src/features/admin/components/feature-settings-form.tsx
git commit -m "feat: add features admin settings page with toggle form"
```

---

### Task 8: Verify build and test manually

**Step 1: Run the dev server**

Run: `npm run dev`

**Step 2: Navigate to admin settings pages**

- Go to `/admin/settings` — should show General form with nav sidebar
- Go to `/admin/settings/branding` — should show Branding form
- Go to `/admin/settings/features` — should show feature toggles
- Test on mobile viewport (375px) — nav should be a dropdown Select

**Step 3: Test saving settings**

- Change app name, click Save — should show success toast
- Toggle a feature flag — should save immediately with toast
- Refresh page — settings should persist from database

**Step 4: Test non-admin access**

- As non-admin user, navigate to `/admin/settings` — should redirect to `/dashboard`

**Step 5: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix: admin settings adjustments from manual testing"
```
