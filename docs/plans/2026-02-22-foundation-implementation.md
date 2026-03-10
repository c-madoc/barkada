# Procraft Foundation Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Scaffold a scalable Next.js 16 + local Supabase + Trigger.dev web app with auth, landing page, and dashboard.

**Architecture:** Feature-based modular structure with `src/` directory. Route groups for marketing, auth, and dashboard. Proxy-based auth via Next.js 16's `proxy.ts`. Trigger.dev tasks at project root in `/trigger`.

**Tech Stack:** Next.js 16, TypeScript, Tailwind CSS, ShadCN UI, Supabase (local Docker), Trigger.dev v3

**Design doc:** `docs/plans/2026-02-22-foundation-design.md`

---

### Task 1: Scaffold Next.js 16 Project

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`

**Step 1: Create Next.js app**

```bash
cd C:/Users/Keega/Documents/Procraft/lab/procraft
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
```

When prompted:
- Would you like to use Turbopack? **Yes**

Note: This will detect the existing git repo and `docs/` folder. That's fine — it scaffolds around existing files.

**Step 2: Verify it runs**

```bash
cd C:/Users/Keega/Documents/Procraft/lab/procraft
npm run dev
```

Expected: Dev server starts on http://localhost:3000, default Next.js page renders.

**Step 3: Commit**

```bash
git add -A
git commit -m "feat: scaffold Next.js 16 project with TypeScript and Tailwind"
```

---

### Task 2: Initialize Local Supabase

**Files:**
- Create: `supabase/config.toml`, `supabase/.gitignore`, `supabase/seed.sql`

**Step 1: Initialize Supabase**

```bash
cd C:/Users/Keega/Documents/Procraft/lab/procraft
npx supabase init
```

This creates the `supabase/` directory with `config.toml`.

**Step 2: Start local Supabase**

```bash
npx supabase start
```

This pulls Docker images and starts local services. Takes a few minutes on first run. When done, it prints local URLs and keys:
- API URL: `http://127.0.0.1:54321`
- Studio URL: `http://127.0.0.1:54323`
- anon key: (printed)
- service_role key: (printed)

**Step 3: Create .env.local with local Supabase credentials**

```bash
npx supabase status
```

Use the output to create `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key from supabase status>
SUPABASE_SERVICE_ROLE_KEY=<service_role key from supabase status>
```

**Step 4: Add .env.local to .gitignore**

Verify `.env.local` is in `.gitignore` (Next.js scaffold should have added it). If not, add it.

**Step 5: Commit**

```bash
git add supabase/ .gitignore
git commit -m "feat: initialize local Supabase with Docker"
```

---

### Task 3: Configure Supabase MCP Server

**Files:**
- Create: `.mcp.json` (project root)

**Step 1: Create MCP configuration**

Create `.mcp.json` at project root. This configures the Supabase MCP server so Claude can access the local database directly.

```json
{
  "mcpServers": {
    "supabase": {
      "command": "npx",
      "args": [
        "-y",
        "@supabase/mcp-server-supabase@latest",
        "--read-only=false",
        "--project-ref",
        "local"
      ],
      "env": {
        "SUPABASE_ACCESS_TOKEN": "<get from supabase status or use local default>"
      }
    }
  }
}
```

Note: For local Supabase, we may need to use the `--db-url` flag instead with `postgresql://postgres:postgres@127.0.0.1:54322/postgres`. Check the MCP server docs for local connection support. If the official Supabase MCP doesn't support local, use a generic Postgres MCP server instead:

```json
{
  "mcpServers": {
    "postgres": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-postgres",
        "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
      ]
    }
  }
}
```

**Step 2: Commit**

```bash
git add .mcp.json
git commit -m "feat: add MCP server config for local Supabase access"
```

---

### Task 4: Create Database Migration — Profiles Table

**Files:**
- Create: `supabase/migrations/<timestamp>_create_profiles.sql`

**Step 1: Create migration file**

```bash
npx supabase migration new create_profiles
```

This creates `supabase/migrations/<timestamp>_create_profiles.sql`.

**Step 2: Write migration SQL**

```sql
-- Create profiles table
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  first_name text,
  last_name text,
  avatar_url text,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null
);

-- Enable RLS
alter table public.profiles enable row level security;

-- RLS policies
create policy "Users can view own profile"
  on public.profiles for select
  using ( auth.uid() = id );

create policy "Users can update own profile"
  on public.profiles for update
  using ( auth.uid() = id );

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, first_name, last_name)
  values (
    new.id,
    new.raw_user_meta_data ->> 'first_name',
    new.raw_user_meta_data ->> 'last_name'
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Updated_at trigger
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger on_profiles_updated
  before update on public.profiles
  for each row execute function public.handle_updated_at();
```

**Step 3: Apply migration**

```bash
npx supabase db push
```

Expected: Migration applied successfully.

**Step 4: Verify in Studio**

Open http://127.0.0.1:54323 and check that the `profiles` table exists with correct columns and RLS policies.

**Step 5: Commit**

```bash
git add supabase/migrations/
git commit -m "feat: add profiles table with RLS and auto-create trigger"
```

---

### Task 5: Install Supabase Client Libraries

**Files:**
- Create: `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/proxy.ts`

**Step 1: Install packages**

```bash
npm install @supabase/supabase-js @supabase/ssr
```

**Step 2: Create browser client**

File: `src/lib/supabase/client.ts`

```typescript
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
```

**Step 3: Create server client**

File: `src/lib/supabase/server.ts`

```typescript
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component — the proxy handles refresh.
          }
        },
      },
    }
  );
}
```

**Step 4: Create proxy session helper**

File: `src/lib/supabase/proxy.ts`

```typescript
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // IMPORTANT: Use getUser() not getSession() — getUser() revalidates the token
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Redirect unauthenticated users away from protected routes
  if (
    !user &&
    request.nextUrl.pathname.startsWith("/dashboard")
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // Redirect authenticated users away from auth pages
  if (
    user &&
    (request.nextUrl.pathname.startsWith("/login") ||
      request.nextUrl.pathname.startsWith("/signup"))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
```

**Step 5: Commit**

```bash
git add src/lib/supabase/ package.json package-lock.json
git commit -m "feat: add Supabase client libraries (browser, server, proxy)"
```

---

### Task 6: Create proxy.ts (Next.js 16 Auth Proxy)

**Files:**
- Create: `src/proxy.ts`

Note: With `src/` directory, proxy.ts goes inside `src/` at the same level as `app/`.

**Step 1: Create proxy file**

File: `src/proxy.ts`

```typescript
import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico, sitemap.xml, robots.txt
     * - image files
     */
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
```

**Step 2: Commit**

```bash
git add src/proxy.ts
git commit -m "feat: add Next.js 16 proxy for Supabase auth"
```

---

### Task 7: Initialize ShadCN UI + Install Components

**Files:**
- Create: `components.json`, `src/lib/utils.ts`, `src/components/ui/*.tsx`

**Step 1: Initialize ShadCN**

```bash
npx shadcn@latest init
```

When prompted:
- Style: **New York**
- Base color: **Neutral** (or user preference)
- CSS variables: **Yes**
- Use `src/` directory: should auto-detect
- Where to put components: `src/components`
- Where to put utils: `src/lib/utils`

This creates `components.json` and `src/lib/utils.ts` with the `cn()` helper.

**Step 2: Install required components**

```bash
npx shadcn@latest add button input label card separator avatar dropdown-menu sheet
```

Note: We'll use ShadCN's built-in sidebar component for the dashboard. Install it:

```bash
npx shadcn@latest add sidebar
```

**Step 3: Verify components exist**

Check that `src/components/ui/` contains: `button.tsx`, `input.tsx`, `label.tsx`, `card.tsx`, `separator.tsx`, `avatar.tsx`, `dropdown-menu.tsx`, `sheet.tsx`, `sidebar.tsx`.

**Step 4: Commit**

```bash
git add components.json src/lib/utils.ts src/components/ui/ src/app/globals.css tailwind.config.ts
git commit -m "feat: initialize ShadCN UI and install base components"
```

---

### Task 8: Build Auth Server Actions

**Files:**
- Create: `src/features/auth/actions.ts`

**Step 1: Create auth actions**

File: `src/features/auth/actions.ts`

```typescript
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const supabase = await createClient();

  const data = {
    email: formData.get("email") as string,
    password: formData.get("password") as string,
  };

  const { error } = await supabase.auth.signInWithPassword(data);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signUp(formData: FormData) {
  const supabase = await createClient();

  const data = {
    email: formData.get("email") as string,
    password: formData.get("password") as string,
    options: {
      data: {
        first_name: formData.get("first_name") as string,
        last_name: formData.get("last_name") as string,
      },
    },
  };

  const { error } = await supabase.auth.signUp(data);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect("/login?message=Check your email to confirm your account");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}
```

**Step 2: Commit**

```bash
git add src/features/auth/actions.ts
git commit -m "feat: add auth server actions (signIn, signUp, signOut)"
```

---

### Task 9: Build Auth Form Components

**Files:**
- Create: `src/features/auth/components/login-form.tsx`, `src/features/auth/components/signup-form.tsx`

**Step 1: Create login form**

File: `src/features/auth/components/login-form.tsx`

```tsx
"use client";

import { useActionState } from "react";
import { signIn } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import Link from "next/link";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(
    async (_prev: { error: string } | null, formData: FormData) => {
      const result = await signIn(formData);
      return result ?? null;
    },
    null
  );

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">Sign in</CardTitle>
        <CardDescription>
          Enter your email and password to access your account
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {state?.error && (
            <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
              {state.error}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder="you@example.com"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              placeholder="Your password"
              required
              minLength={6}
            />
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Signing in..." : "Sign in"}
          </Button>
          <p className="text-sm text-center text-muted-foreground">
            Don&apos;t have an account?{" "}
            <Link href="/signup" className="text-primary underline">
              Sign up
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Create signup form**

File: `src/features/auth/components/signup-form.tsx`

```tsx
"use client";

import { useActionState } from "react";
import { signUp } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import Link from "next/link";

export function SignupForm() {
  const [state, formAction, pending] = useActionState(
    async (_prev: { error: string } | null, formData: FormData) => {
      const result = await signUp(formData);
      return result ?? null;
    },
    null
  );

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">Create an account</CardTitle>
        <CardDescription>
          Enter your details to get started
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {state?.error && (
            <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
              {state.error}
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="first_name">First name</Label>
              <Input
                id="first_name"
                name="first_name"
                placeholder="John"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="last_name">Last name</Label>
              <Input
                id="last_name"
                name="last_name"
                placeholder="Doe"
                required
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder="you@example.com"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              placeholder="Create a password"
              required
              minLength={6}
            />
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Creating account..." : "Sign up"}
          </Button>
          <p className="text-sm text-center text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="text-primary underline">
              Sign in
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
```

**Step 3: Commit**

```bash
git add src/features/auth/components/
git commit -m "feat: add login and signup form components"
```

---

### Task 10: Build Auth Pages & Layout

**Files:**
- Create: `src/app/(auth)/layout.tsx`, `src/app/(auth)/login/page.tsx`, `src/app/(auth)/signup/page.tsx`, `src/app/(auth)/callback/route.ts`

**Step 1: Create auth layout**

File: `src/app/(auth)/layout.tsx`

```tsx
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      {children}
    </div>
  );
}
```

**Step 2: Create login page**

File: `src/app/(auth)/login/page.tsx`

```tsx
import { LoginForm } from "@/features/auth/components/login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const { message } = await searchParams;

  return (
    <div className="flex flex-col items-center gap-4">
      {message && (
        <div className="text-sm text-muted-foreground bg-muted p-3 rounded-md max-w-md w-full text-center">
          {message}
        </div>
      )}
      <LoginForm />
    </div>
  );
}
```

**Step 3: Create signup page**

File: `src/app/(auth)/signup/page.tsx`

```tsx
import { SignupForm } from "@/features/auth/components/signup-form";

export default function SignupPage() {
  return <SignupForm />;
}
```

**Step 4: Create auth callback route**

File: `src/app/(auth)/callback/route.ts`

```typescript
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // Auth error — redirect to login with error
  return NextResponse.redirect(`${origin}/login?message=Could not authenticate`);
}
```

**Step 5: Commit**

```bash
git add src/app/\(auth\)/
git commit -m "feat: add auth pages (login, signup, callback)"
```

---

### Task 11: Build Landing Page

**Files:**
- Create: `src/app/(marketing)/layout.tsx`, replace `src/app/(marketing)/page.tsx` (move existing `src/app/page.tsx`)

**Step 1: Move the default page into the marketing route group**

The scaffold creates `src/app/page.tsx`. We need to replace it with our landing page and wrap it in the marketing layout.

Delete the default `src/app/page.tsx` and create:

File: `src/app/(marketing)/layout.tsx`

```tsx
export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
```

File: `src/app/(marketing)/page.tsx`

```tsx
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="border-b">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <span className="text-xl font-bold">Procraft</span>
          <div className="flex items-center gap-4">
            <Link href="/login">
              <Button variant="ghost">Sign in</Button>
            </Link>
            <Link href="/signup">
              <Button>Get started</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex flex-1 items-center justify-center">
        <div className="container mx-auto px-4 text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            Build something great
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            A scalable foundation for your next project. Get started in minutes
            with authentication, database, and background tasks built in.
          </p>
          <div className="mt-10 flex items-center justify-center gap-4">
            <Link href="/signup">
              <Button size="lg">Get started</Button>
            </Link>
            <Link href="/login">
              <Button variant="outline" size="lg">
                Sign in
              </Button>
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t py-8">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          &copy; {new Date().getFullYear()} Procraft. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
```

**Step 2: Delete the default page**

Remove `src/app/page.tsx` (the Next.js scaffold default). The `(marketing)/page.tsx` now serves `/`.

**Step 3: Verify**

Run `npm run dev` and visit http://localhost:3000. The landing page should render with header, hero, and footer.

**Step 4: Commit**

```bash
git add src/app/
git commit -m "feat: add landing page with hero section and CTA"
```

---

### Task 12: Build Dashboard Layout with Sidebar

**Files:**
- Create: `src/app/(dashboard)/layout.tsx`, `src/components/app-sidebar.tsx`

**Step 1: Create the app sidebar component**

File: `src/components/app-sidebar.tsx`

```tsx
"use client";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { LayoutDashboard, LogOut } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/features/auth/actions";

const navItems = [
  {
    title: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
];

export function AppSidebar() {
  return (
    <Sidebar>
      <SidebarHeader className="border-b px-6 py-4">
        <span className="text-lg font-bold">Procraft</span>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <Link href={item.href}>
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => signOut()}
              className="text-muted-foreground"
            >
              <LogOut />
              <span>Sign out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
```

**Step 2: Create dashboard layout**

File: `src/app/(dashboard)/layout.tsx`

```tsx
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <main className="flex-1">
        <header className="flex h-16 items-center gap-4 border-b px-6">
          <SidebarTrigger />
        </header>
        <div className="p-6">{children}</div>
      </main>
    </SidebarProvider>
  );
}
```

**Step 3: Install lucide-react for icons**

```bash
npm install lucide-react
```

Note: ShadCN may have already installed this. Check `package.json` first — skip if present.

**Step 4: Commit**

```bash
git add src/app/\(dashboard\)/ src/components/app-sidebar.tsx package.json package-lock.json
git commit -m "feat: add dashboard layout with sidebar navigation"
```

---

### Task 13: Build Dashboard Page

**Files:**
- Create: `src/app/(dashboard)/dashboard/page.tsx`

**Step 1: Create dashboard page**

File: `src/app/(dashboard)/dashboard/page.tsx`

```tsx
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", user.id)
    .single();

  const displayName = profile?.first_name
    ? `${profile.first_name} ${profile.last_name ?? ""}`.trim()
    : user.email;

  return (
    <div>
      <h1 className="text-3xl font-bold">Welcome, {displayName}</h1>
      <p className="mt-2 text-muted-foreground">
        This is your dashboard. Start building something great.
      </p>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/\(dashboard\)/dashboard/
git commit -m "feat: add dashboard page with user profile greeting"
```

---

### Task 14: Update Root Layout

**Files:**
- Modify: `src/app/layout.tsx`

**Step 1: Update root layout**

Replace the default `src/app/layout.tsx` with a clean version. Keep the font and globals import but remove Next.js boilerplate content.

```tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Procraft",
  description: "Build something great",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
```

**Step 2: Commit**

```bash
git add src/app/layout.tsx
git commit -m "feat: update root layout with clean defaults"
```

---

### Task 15: Initialize Trigger.dev

**Files:**
- Create: `trigger.config.ts`, `trigger/example.ts`

**Step 1: Initialize Trigger.dev**

```bash
cd C:/Users/Keega/Documents/Procraft/lab/procraft
npx trigger.dev@latest init
```

When prompted:
- Select or create a project in the Trigger.dev dashboard
- This creates `trigger.config.ts` and `trigger/` directory

If you don't have a Trigger.dev account yet, the CLI will guide you to create one.

**Step 2: Add TRIGGER_SECRET_KEY to .env.local**

Add to `.env.local`:

```env
TRIGGER_SECRET_KEY=tr_dev_<your_key_from_dashboard>
```

**Step 3: Create example task**

If `trigger/example.ts` wasn't created by init, create it:

File: `trigger/example.ts`

```typescript
import { task, logger } from "@trigger.dev/sdk";

export const helloWorldTask = task({
  id: "hello-world",
  maxDuration: 30,
  run: async (payload: { name: string }) => {
    logger.info("Hello from Trigger.dev!", { name: payload.name });
    return { message: `Hello, ${payload.name}!` };
  },
});
```

**Step 4: Add dev script for concurrent development**

Update `package.json` scripts:

```json
{
  "scripts": {
    "dev": "next dev --turbopack",
    "dev:trigger": "npx trigger.dev@latest dev",
    "dev:all": "npx concurrently --kill-others \"npm run dev\" \"npm run dev:trigger\"",
    "build": "next build",
    "start": "next start",
    "lint": "next lint"
  }
}
```

Install concurrently:

```bash
npm install -D concurrently
```

**Step 5: Commit**

```bash
git add trigger/ trigger.config.ts package.json package-lock.json
git commit -m "feat: initialize Trigger.dev with example task"
```

---

### Task 16: Configure Supabase for Local Auth (Disable Email Confirmation)

**Files:**
- Modify: `supabase/config.toml`

**Step 1: Update config for local development**

In `supabase/config.toml`, find the `[auth]` section and set:

```toml
[auth]
enabled = true
site_url = "http://localhost:3000"

[auth.email]
enable_confirmations = false
```

Setting `enable_confirmations = false` allows signup without email verification in local dev. This is critical for local testing.

**Step 2: Restart Supabase**

```bash
npx supabase stop
npx supabase start
```

**Step 3: Commit**

```bash
git add supabase/config.toml
git commit -m "feat: configure Supabase for local dev (disable email confirmation)"
```

---

### Task 17: Create CLAUDE.md

**Files:**
- Create: `CLAUDE.md`

**Step 1: Create project documentation for future sessions**

File: `CLAUDE.md`

```markdown
# Procraft

## Overview

Scalable web app foundation. No specific app direction yet — designed to be built into.

## Tech Stack

- **Frontend:** Next.js 16 (App Router, `src/` directory)
- **Styling:** Tailwind CSS + ShadCN UI (New York style)
- **Auth:** Supabase Auth (email/password) via `proxy.ts`
- **Database:** Local Supabase (Postgres via Docker)
- **Backend tasks:** Trigger.dev v3
- **Package manager:** npm

## Key Architecture

- **Route groups:** `(marketing)` for public, `(auth)` for login/signup, `(dashboard)` for protected
- **Feature-based:** Business logic in `src/features/<domain>/`
- **Shared UI:** ShadCN components in `src/components/ui/`
- **Infrastructure:** Supabase clients in `src/lib/supabase/`
- **Background tasks:** Trigger.dev tasks in `trigger/` (project root)

## Auth Pattern (Next.js 16)

- Uses `proxy.ts` (NOT middleware.ts) — Next.js 16 renamed middleware to proxy
- Export is `export function proxy()` not `export function middleware()`
- Defaults to Node.js runtime (not Edge)
- Use `supabase.auth.getUser()` for auth checks (not `getSession()`)
- Use only `getAll()`/`setAll()` for cookies (not individual get/set/remove)

## Commands

- `npm run dev` — Start Next.js dev server
- `npm run dev:trigger` — Start Trigger.dev dev server
- `npm run dev:all` — Start both concurrently
- `npx supabase start` — Start local Supabase
- `npx supabase stop` — Stop local Supabase
- `npx supabase db push` — Apply migrations
- `npx supabase migration new <name>` — Create new migration

## Database

- Local Supabase: `postgresql://postgres:postgres@127.0.0.1:54322/postgres`
- Studio: http://127.0.0.1:54323
- Tables: `profiles` (auto-created on signup via trigger)

## File Conventions

- Max ~500 lines per file
- Server actions in `src/features/<domain>/actions.ts`
- Supabase clients: browser (`client.ts`), server (`server.ts`), proxy (`proxy.ts`)
- Trigger.dev tasks: `trigger/<task-name>.ts` with type-only imports when triggering from Next.js
```

**Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: add CLAUDE.md with project conventions and architecture"
```

---

### Task 18: Full Verification

**Step 1: Start all services**

```bash
npx supabase start
npm run dev
```

**Step 2: Test landing page**

Visit http://localhost:3000 — should see landing page with hero, header, and CTA buttons.

**Step 3: Test signup flow**

1. Click "Get started" or visit http://localhost:3000/signup
2. Fill in first name, last name, email, password
3. Submit — should redirect to `/login` (or directly to `/dashboard` since email confirmation is disabled)

**Step 4: Test login flow**

1. Visit http://localhost:3000/login
2. Enter the email and password from signup
3. Submit — should redirect to `/dashboard`

**Step 5: Test dashboard**

Should see sidebar with navigation and "Welcome, [Name]" greeting.

**Step 6: Test sign out**

Click "Sign out" in sidebar footer — should redirect to landing page.

**Step 7: Test route protection**

Visit http://localhost:3000/dashboard while logged out — should redirect to `/login`.

**Step 8: Test auth redirect**

Visit http://localhost:3000/login while logged in — should redirect to `/dashboard`.

**Step 9: Verify database**

Open http://127.0.0.1:54323 (Supabase Studio) and check that the `profiles` table has a row for the signed-up user with `first_name` and `last_name` populated.

---

## Summary

| Task | What it does |
|------|-------------|
| 1 | Scaffold Next.js 16 project |
| 2 | Initialize local Supabase with Docker |
| 3 | Configure MCP server for DB access |
| 4 | Create profiles migration with RLS |
| 5 | Set up Supabase client libraries |
| 6 | Create proxy.ts for auth |
| 7 | Initialize ShadCN and install components |
| 8 | Build auth server actions |
| 9 | Build auth form components |
| 10 | Build auth pages and layout |
| 11 | Build landing page |
| 12 | Build dashboard layout with sidebar |
| 13 | Build dashboard page |
| 14 | Update root layout |
| 15 | Initialize Trigger.dev |
| 16 | Configure local Supabase auth |
| 17 | Create CLAUDE.md |
| 18 | Full verification |
