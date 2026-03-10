# App Template

A scalable web app foundation with authentication, database, background tasks, and email built in.

## Stack

- **Frontend:** Next.js 16 (App Router) + Tailwind CSS v4 + ShadCN UI
- **Auth:** Supabase Auth (email/password)
- **Database:** Supabase (Postgres)
- **Background tasks:** Trigger.dev v3
- **Email:** Resend + React Email

## Quick Start

### 1. Create your project

Click **"Use this template"** on GitHub, then clone your new repo:

```bash
git clone <your-new-repo-url>
cd <your-app-name>
```

### 2. Run the setup script

```bash
./setup.sh <your-app-name>
```

This renames the project and installs dependencies.

### 3. Start Supabase

Requires [Docker](https://www.docker.com/) and [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```bash
npx supabase start
```

### 4. Configure environment

```bash
cp .env.example .env.local
```

Fill in `.env.local` with the keys from `npx supabase status`.

### 5. Apply database migrations

```bash
npx supabase db push
```

### 6. Start development

```bash
npm run dev:all
```

## Services

| Service | URL |
|---------|-----|
| App | http://localhost:3000 |
| Supabase Studio | http://localhost:54323 |
| Inbucket (email) | http://localhost:54324 |

## Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Next.js dev server |
| `npm run dev:trigger` | Start Trigger.dev dev server |
| `npm run dev:all` | Start both concurrently |
| `npx supabase start` | Start local Supabase |
| `npx supabase stop` | Stop local Supabase |
| `npx supabase db push` | Apply database migrations |
