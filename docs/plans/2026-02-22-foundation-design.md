# Procraft Foundation Design

**Date:** 2026-02-22
**Status:** Approved

## Goal

Create a scalable web app foundation with no specific app direction yet. The stack should be easy to build into and extend over time.

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | Next.js 16 + Tailwind CSS + ShadCN UI | Routes, UI, server actions |
| Auth | Supabase Auth + proxy.ts | Email/password, session management |
| Database | Local Supabase (Postgres via Docker) | Profiles table, RLS, migrations |
| Backend | Trigger.dev v3 | Background tasks (scaffold only for now) |
| Dev Tooling | Supabase MCP server | Direct DB access from Claude |

## Architecture: Feature-Based Modular

```
procraft/
├── src/
│   ├── app/
│   │   ├── (marketing)/             # Public pages
│   │   │   ├── page.tsx             # Landing page (/)
│   │   │   └── layout.tsx           # Marketing layout
│   │   ├── (auth)/                  # Auth pages
│   │   │   ├── login/page.tsx       # /login
│   │   │   ├── signup/page.tsx      # /signup
│   │   │   ├── callback/route.ts    # /callback (Supabase auth callback)
│   │   │   └── layout.tsx           # Centered card layout
│   │   ├── (dashboard)/             # Protected app area
│   │   │   ├── dashboard/page.tsx   # /dashboard
│   │   │   └── layout.tsx           # Sidebar + main content
│   │   ├── layout.tsx               # Root layout
│   │   └── globals.css
│   │
│   ├── features/
│   │   └── auth/
│   │       ├── actions.ts           # signIn, signUp, signOut server actions
│   │       └── components/          # Login form, signup form
│   │
│   ├── components/
│   │   ├── ui/                      # ShadCN components
│   │   └── sidebar.tsx              # Dashboard sidebar
│   │
│   └── lib/
│       ├── supabase/
│       │   ├── client.ts            # Browser client
│       │   ├── server.ts            # Server client
│       │   └── proxy.ts             # Session update logic
│       └── utils.ts                 # cn() and shared utilities
│
├── trigger/                          # Trigger.dev tasks
│   └── example.ts
├── trigger.config.ts
│
├── supabase/
│   ├── config.toml
│   └── migrations/
│       └── 00001_create_profiles.sql
│
├── proxy.ts                         # Next.js 16 proxy
├── next.config.ts
├── tailwind.config.ts
├── components.json
├── tsconfig.json
├── package.json
└── .env.local
```

## Routing

| Route | Group | Access | Description |
|---|---|---|---|
| `/` | `(marketing)` | Public | Landing page with hero and CTA |
| `/login` | `(auth)` | Public (redirects if logged in) | Email/password sign in |
| `/signup` | `(auth)` | Public (redirects if logged in) | Email/password sign up |
| `/callback` | `(auth)` | Public | Supabase auth callback handler |
| `/dashboard` | `(dashboard)` | Protected | Main app area |

## Auth Design

### Proxy (proxy.ts)

Next.js 16 uses `export function proxy()` (replaces `middleware.ts`). Runs on Node.js runtime by default.

Responsibilities:
- Refresh Supabase auth tokens on every request via `updateSession()`
- Redirect unauthenticated users from `/dashboard/*` to `/login`
- Redirect authenticated users from `/login`, `/signup` to `/dashboard`
- Skip static assets, API routes, and auth callback

### Supabase Clients

- **Browser client** (`lib/supabase/client.ts`): `createBrowserClient()` for client components
- **Server client** (`lib/supabase/server.ts`): `createServerClient()` using `cookies()` for server components and server actions
- **Proxy client** (`lib/supabase/proxy.ts`): Specialized client for token refresh in proxy.ts

Rules:
- Use only `getAll()` and `setAll()` for cookies (not individual get/set/remove)
- Use `supabase.auth.getUser()` for auth checks (not `getSession()`)
- Proxy is for optimistic checks only; true authorization in server components

### Server Actions

- `signIn(formData)` — calls `signInWithPassword()`, redirects to `/dashboard`
- `signUp(formData)` — calls `signUp()`, redirects to `/login` with message
- `signOut()` — calls `signOut()`, redirects to `/`

## Database

### Profiles Table

```sql
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  first_name text,
  last_name text,
  avatar_url text,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);
```

### Auto-Create Profile Trigger

Database trigger on `auth.users` insert to automatically create a profiles row.

## Local Supabase Setup

- `supabase init` to scaffold config
- `supabase start` to run Docker containers
- Migrations managed via `supabase/migrations/`
- Local Studio at `http://localhost:54323`

### MCP Server

Configure Supabase MCP server in Claude's settings to connect to local Postgres (`postgresql://postgres:postgres@localhost:54322/postgres`). Enables direct SQL, migration management, and schema inspection. Use WebTool if you need to research how to set this up.

## Trigger.dev Integration

- `trigger.config.ts` at project root
- Tasks in `/trigger` directory
- `TRIGGER_SECRET_KEY` in `.env.local`
- Initial example task for setup verification
- Server actions/API routes trigger tasks via `tasks.trigger()` with type-only imports

## UI Design

### Landing Page (/)

Minimal marketing page:
- Hero section: heading, subtext, CTA button to `/signup`
- ShadCN Button + Tailwind styling

### Auth Pages (/login, /signup)

- Centered card layout
- ShadCN Card, Input, Button, Label
- Server action form submission
- Inline error/success messages

### Dashboard Layout

- **Sidebar**: App name at top, nav links, sign out at bottom
- **Main content**: Welcome message with user's name
- **Responsive**: Sidebar collapses on mobile (ShadCN Sheet)

### ShadCN Components

Install: `button`, `input`, `label`, `card`, `sidebar`, `separator`, `avatar`, `dropdown-menu`, `sheet`
