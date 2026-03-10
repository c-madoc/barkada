---
name: setup-template
description: Use when setting up this project from a fresh clone, spinning up local Supabase Docker containers, configuring environment variables, applying database migrations, or starting development servers. Use when onboarding, troubleshooting startup issues, or explaining the local dev environment.
---

# App Template Project Setup

## Overview

Guided setup for the App Template monorepo template. Creates a todo list, gathers info from the user, automates what it can, and tells the user what they need to do manually.

## When to Use

- Fresh clone — getting the project running for the first time
- Onboarding — explaining the local dev environment
- Troubleshooting — startup issues, missing env vars, Docker problems

## Setup Flow

When invoked, follow this exact sequence:

### Step 1: Create Task List

Use `TaskCreate` to create these tasks (mark dependencies where noted):

1. **Check prerequisites** — Verify Node.js, Docker, Git are available
2. **Gather project info from user** — App name, platforms, external services
3. **Run setup script** — Execute `setup.sh` with app name (blocked by #2)
4. **Start local Supabase** — `npx supabase start` (blocked by #1)
5. **Get Supabase keys** — `npx supabase status` (blocked by #4)
6. **Create environment files** — Root `.env`, `apps/web/.env.local`, `apps/mobile/.env.local` (blocked by #2, #5)
7. **Apply database migrations** — `npx supabase db push --local` (blocked by #4)
8. **Configure Supabase Vault** — Push webhook URL + secret (blocked by #7)
9. **Configure Google OAuth** — Google Cloud Console credentials + env vars (optional, blocked by #6)
10. **Enable Supabase MCP** — Verify `.mcp.json` and settings (blocked by #4)
11. **Remove template development section** — Strip the "Template Development" section from root `CLAUDE.md` (blocked by #3)
12. **Verify setup** — Start dev servers, confirm app loads (blocked by #6, #7)

### Step 2: Check Prerequisites

Run these checks in parallel via Bash:

```bash
node --version          # Need 20+
docker info             # Must be running
git --version           # Must be installed
npx supabase --version  # CLI available
```

If Docker is not running, STOP and tell the user:
> "Docker Desktop must be running before we can continue. Please start it and let me know when it's ready."

### Step 3: Gather Info from User

Use `AskUserQuestion` with these questions:

**Question 1: "What should the app be called?"**
- Options: Use default "App Template", Enter custom name
- This feeds into `setup.sh` — needs kebab-case (e.g. `my-cool-app`)

**Question 2: "Which platforms are you setting up?"**
- Options: Web only, Web + Mobile, All (Web + Mobile + Trigger.dev)
- Determines which env files to create and what to verify

**Question 3: "Do you have accounts for these external services?"**
- Options presented based on platform choice:
  - Trigger.dev (needed for background jobs: invite emails, push notifications, cron)
  - Resend (needed for transactional email)
- If they don't have accounts, inform them where to sign up and what keys they'll need, then continue setup — the app runs without these (features degrade gracefully)

### Step 4: Run Setup Script

If `setup.sh` exists and user provided a custom app name:

```bash
chmod +x setup.sh
./setup.sh <kebab-case-app-name>
```

This replaces "App Template", `{app-name}`, and "app-template" across ~13 files, runs `npm install`, then self-deletes.

If `setup.sh` is missing (already ran), just run `npm install`.

### Step 5: Start Supabase & Get Keys

```bash
npx supabase start
```

First run pulls Docker images (2-5 min). Then get keys:

```bash
npx supabase status
```

**Capture these three values** — they're needed for env files:
- `API URL` (usually `http://127.0.0.1:54321`)
- `anon key` (long JWT)
- `service_role key` (long JWT)

### Step 6: Create Environment Files

**Three env files are needed for the monorepo:**

#### Root `.env` (shared via Turborepo `globalEnv`)

```bash
cp .env.example .env
```

Fill in:
```env
APP_NAME="<Display Name from setup.sh>"
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY=<from supabase status>
SUPABASE_SERVICE_ROLE_KEY=<from supabase status>
```

#### Web: `apps/web/.env.local`

```bash
cp apps/web/.env.example apps/web/.env.local
```

Fill in with Supabase keys. For Trigger.dev and Resend keys, either fill in real values or leave placeholders — the app starts without them.

#### Mobile: `apps/mobile/.env.local`

```bash
cp apps/mobile/.env.example apps/mobile/.env.local
```

Fill in with Supabase anon key from `npx supabase status`.

Only needed if user selected mobile platform.

### Step 7: Apply Migrations

```bash
npx supabase db push --local
```

This runs all migrations in `supabase/migrations/` plus `supabase/seed.sql`.

**Seed creates a test admin user:**
- Email: `admin@app.com`
- Password: `123123123`
- Role: admin (first user auto-gets admin)

### Step 8: Configure Supabase Vault

The push notification pipeline requires secrets in Supabase Vault. Use the Supabase MCP tool to execute SQL:

```sql
SELECT vault.create_secret(
  'http://localhost:3000/api/webhooks/push-notification',
  'push_webhook_url',
  'Push notification webhook URL'
);

SELECT vault.create_secret(
  'local-dev-push-webhook-secret-do-not-use-in-prod',
  'push_webhook_secret',
  'Push notification webhook secret'
);
```

The `push_webhook_secret` value must match `PUSH_WEBHOOK_SECRET` in `apps/web/.env.local`.

### Step 9: Configure Google OAuth (Optional)

Google Sign-In requires credentials from Google Cloud Console. Skip this step if not using Google auth — the app works fine with email/password only.

**1. Create Google Cloud Project & OAuth Consent Screen:**

- Go to [Google Cloud Console](https://console.cloud.google.com/)
- Create a new project (or select existing)
- Navigate to **APIs & Services > OAuth consent screen**
- Choose "External" user type
- Fill in app name, user support email, developer contact email
- Add scopes: `email`, `profile`, `openid`
- Add test users if in "Testing" publishing status

**2. Create OAuth Credentials:**

You need **one Web client** (used by both web app and mobile via Supabase):

- Go to **APIs & Services > Credentials > Create Credentials > OAuth client ID**
- Application type: **Web application**
- Authorized redirect URIs:
  - Local dev: `http://127.0.0.1:54321/auth/v1/callback`
  - Production: `https://<your-project-ref>.supabase.co/auth/v1/callback`
- Copy the **Client ID** and **Client Secret**

For mobile development builds (not Expo Go), you also need platform-specific clients — but only the Web Client ID is used in code:
- **iOS:** Create an iOS client with your app's bundle ID
- **Android:** Create an Android client with your app's SHA-1 fingerprint

**3. Add credentials to environment files:**

Root `.env`:
```env
GOOGLE_CLIENT_ID=<web-client-id>
GOOGLE_CLIENT_SECRET=<web-client-secret>
```

Mobile `apps/mobile/.env.local` (same Web Client ID):
```env
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=<web-client-id>
```

**4. Restart Supabase to pick up the new env vars:**

```bash
npx supabase stop
npx supabase start
```

The Google provider is already enabled in `supabase/config.toml` — it reads `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from the root `.env`.

**5. Verify:** Open the app, click "Continue with Google", and confirm the Google account picker appears.

**Note:** Google Sign-In does NOT work in Expo Go (requires native modules). You need a development build for mobile testing. The web app works immediately.

### Step 10: Verify Supabase MCP

The repo includes `.mcp.json` at the root:
```json
{
  "mcpServers": {
    "supabase": {
      "type": "http",
      "url": "http://localhost:54321/mcp?read_only=false"
    }
  }
}
```

This is already tracked in git. Claude Code auto-discovers it. Verify the MCP server is accessible by running a quick query:

```graphql
{ searchDocs(query: "getting started") { totalCount } }
```

Or list tables:
```
mcp__supabase__list_tables(schemas: ["public"])
```

If the MCP server isn't connecting, check that Supabase is running and the user has approved the MCP server in Claude Code's permission prompt.

### Step 11: Remove Template Development Section from CLAUDE.md

The root `CLAUDE.md` contains a "Template Development" section that reminds AI assistants to consider template portability when building features. This section is only relevant during template development — it should be removed when setting up a new project from the template.

Remove the entire `## Template Development` section (from the heading through the "When in doubt..." closing line) from the root `CLAUDE.md`. The project is no longer a template — it's a real app.

### Step 12: Start & Verify

Start the appropriate dev servers:

```bash
# Web only
npm run dev:web

# Web + Mobile
npm run dev       # Starts both via Turborepo

# Everything including Trigger.dev
npm run dev:all
```

**Verification checklist** (tell user to confirm):
- [ ] Web app loads at http://localhost:3000
- [ ] Can log in with `admin@app.com` / `123123123`
- [ ] Supabase Studio accessible at http://localhost:54323
- [ ] Inbucket (email) accessible at http://localhost:54324
- [ ] Mobile app connects (if selected) via Expo Go or dev build

## Sub-Agent Delegation

When executing setup, delegate independent tasks to sub-agents for parallelism:

**Parallel group 1** (after prerequisites pass):
- Agent A: Start Supabase (`npx supabase start`)
- Agent B: Run `setup.sh` or `npm install`

**Parallel group 2** (after Supabase is up):
- Agent A: Get keys + create env files
- Agent B: Apply migrations

**Parallel group 3** (after migrations):
- Agent A: Configure Vault secrets
- Agent B: Verify MCP connection

## Service URLs (Local Dev)

| Service | URL |
|---------|-----|
| Web App | http://localhost:3000 |
| Supabase API | http://127.0.0.1:54321 |
| Supabase Studio | http://127.0.0.1:54323 |
| Inbucket (email) | http://127.0.0.1:54324 |
| Postgres | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |

## What Users Need to Do Themselves

These require manual action — Claude cannot do them:

| Action | When | Where |
|--------|------|-------|
| Install Docker Desktop | Before setup | [docker.com](https://docker.com/products/docker-desktop) |
| Start Docker Desktop | Before setup | System tray / Applications |
| Create Trigger.dev account | When ready for background jobs | [trigger.dev](https://trigger.dev) |
| Create Trigger.dev project | After account | Dashboard > New Project |
| Create Resend account | When ready for email | [resend.com](https://resend.com) |
| Verify sending domain | After Resend account | Resend dashboard > Domains |
| Create Expo account | When ready for mobile push | [expo.dev](https://expo.dev) |
| Install Expo Go on device | For mobile testing | App Store / Play Store |
| Create Google Cloud project | When ready for Google Sign-In | [console.cloud.google.com](https://console.cloud.google.com) |
| Set up OAuth consent screen | After Google Cloud project | APIs & Services > OAuth consent screen |
| Create OAuth credentials | After consent screen | APIs & Services > Credentials |

**Tell the user about these at the appropriate time, not all at once.** Only mention external services when the user is ready for those features.

## Quick Reference — All Commands

| Command | Purpose |
|---------|---------|
| `./setup.sh <name>` | One-time project rename + install |
| `npm install` | Install all workspace dependencies |
| `npx supabase start` | Start local Supabase Docker containers |
| `npx supabase stop` | Stop containers (preserves data) |
| `npx supabase status` | Show URLs, ports, and keys |
| `npx supabase db push --local` | Apply migrations to local DB |
| `npx supabase db reset` | Reset DB (re-runs migrations + seed) |
| `npm run dev:web` | Start web app only |
| `npm run dev:mobile` | Start mobile app only |
| `npm run dev:trigger` | Start Trigger.dev dev server |
| `npm run dev` | Start web + mobile via Turborepo |
| `npm run dev:all` | Start everything + Trigger.dev |
| `npm run build:web` | Production build (web) |

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `supabase start` hangs | Docker Desktop not running. Start it first. |
| Port conflicts | Another Supabase instance running. `npx supabase stop` first. |
| "relation does not exist" | Migrations not applied. `npx supabase db push --local` |
| Can't log in with seed user | Reset DB: `npx supabase db reset` |
| `setup.sh` not found | Already ran (self-deletes). Just use `npm install`. |
| Mobile can't reach Supabase | IPv6 issue. The dev script uses `--localhost` + `ipv4first` to fix this. |
| MCP server not connecting | Supabase not running, or user hasn't approved the MCP server permission in Claude Code. |
| Push notifications not working | Check Vault secrets are set and `PUSH_WEBHOOK_SECRET` matches. |
| Emails not arriving | Check Inbucket at http://127.0.0.1:54324 — local emails don't actually send. |
| Google Sign-In not working (web) | Check `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in root `.env`, restart Supabase. |
| Google Sign-In not working (mobile) | Requires dev build (not Expo Go). Check `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` in mobile `.env.local`. |
| Google "redirect_uri_mismatch" error | Add `http://127.0.0.1:54321/auth/v1/callback` to authorized redirect URIs in Google Cloud Console. |
