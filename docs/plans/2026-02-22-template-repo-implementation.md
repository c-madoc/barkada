# App Template — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Turn the "app-template" repo into a reusable GitHub Template with a setup script for quick project spin-up.

**Architecture:** Rename all "Procraft" references to "App Template" / "app-template", move the Trigger.dev project ID to an env var, add a setup script that renames the template to any new project name, and replace the README with a quick-start guide.

**Tech Stack:** Bash (setup script), existing Next.js/Supabase/Trigger.dev stack unchanged.

---

### Task 1: Move Trigger.dev project ID to env variable

**Files:**
- Modify: `trigger.config.ts`
- Modify: `.env.example`

**Step 1: Update trigger.config.ts to read from env**

Replace the contents of `trigger.config.ts` with:

```ts
import { defineConfig } from "@trigger.dev/sdk";

export default defineConfig({
  project: process.env.TRIGGER_PROJECT_REF!,
  dirs: ["./trigger"],
  maxDuration: 60,
  retries: {
    enabledInDev: false,
    default: {
      maxAttempts: 3,
      minTimeoutInMs: 1000,
      maxTimeoutInMs: 10000,
      factor: 2,
      randomize: true,
    },
  },
});
```

**Step 2: Add TRIGGER_PROJECT_REF to .env.example**

Add `TRIGGER_PROJECT_REF=your-trigger-project-ref` to the Trigger.dev section of `.env.example`. The full file should be:

```
# Supabase (local dev defaults — get from `npx supabase status`)
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Trigger.dev
TRIGGER_SECRET_KEY=your-trigger-secret-key
TRIGGER_PROJECT_REF=your-trigger-project-ref

# Resend (https://resend.com/api-keys)
RESEND_API_KEY=your-resend-api-key
EMAIL_FROM=App Template <hello@your-domain.com>
```

**Step 3: Add TRIGGER_PROJECT_REF to .env.local**

Add `TRIGGER_PROJECT_REF=proj_bvrzdwvaujurbjhkdwoh` to the actual `.env.local` file in the Trigger.dev section.

**Step 4: Commit**

```bash
git add trigger.config.ts .env.example
git commit -m "refactor: move Trigger.dev project ID to env variable"
```

---

### Task 2: Rename "Procraft" to "App Template" in source files

**Files to modify (exact changes listed below):**
- `package.json` — line 2
- `src/app/layout.tsx` — line 18
- `src/app/(marketing)/page.tsx` — lines 10, 48
- `src/components/app-sidebar.tsx` — lines 89, 92
- `src/components/mobile-header.tsx` — line 15
- `src/emails/welcome.tsx` — lines 10, 15
- `src/emails/components/layout.tsx` — lines 26, 32
- `trigger/send-email.ts` — line 14
- `supabase/config.toml` — line 5

**Step 1: package.json**

Change `"name": "procraft"` → `"name": "app-template"`

**Step 2: src/app/layout.tsx**

Change `title: "Procraft"` → `title: "App Template"`

**Step 3: src/app/(marketing)/page.tsx**

Change line 10: `<span className="text-xl font-bold">Procraft</span>` → `<span className="text-xl font-bold">App Template</span>`

Change line 48: `&copy; {new Date().getFullYear()} Procraft. All rights reserved.` → `&copy; {new Date().getFullYear()} App Template. All rights reserved.`

**Step 4: src/components/app-sidebar.tsx**

Change line 89: The logo letter `P` → `A`

Change line 92: `<span className="ml-2 text-lg font-bold truncate">Procraft</span>` → `<span className="ml-2 text-lg font-bold truncate">App Template</span>`

**Step 5: src/components/mobile-header.tsx**

Change line 15: `{page?.title ?? "Procraft"}` → `{page?.title ?? "App Template"}`

**Step 6: src/emails/welcome.tsx**

Change line 10: `Welcome to Procraft, ${firstName}!` → `Welcome to App Template, ${firstName}!`

Change line 15: `Thanks for signing up for Procraft.` → `Thanks for signing up for App Template.`

**Step 7: src/emails/components/layout.tsx**

Change line 26: `<Text style={logo}>Procraft</Text>` → `<Text style={logo}>App Template</Text>`

Change line 32: `Procraft &mdash; Built with care.` → `App Template &mdash; Built with care.`

**Step 8: trigger/send-email.ts**

Change line 14: `"Procraft <hello@newsletter.procraft.ai>"` → `"App Template <hello@your-domain.com>"`

**Step 9: supabase/config.toml**

Change line 5: `project_id = "procraft"` → `project_id = "app-template"`

**Step 10: Regenerate package-lock.json**

Run: `npm install`

This updates the name in package-lock.json automatically.

**Step 11: Commit**

```bash
git add package.json package-lock.json src/app/layout.tsx "src/app/(marketing)/page.tsx" src/components/app-sidebar.tsx src/components/mobile-header.tsx src/emails/welcome.tsx src/emails/components/layout.tsx trigger/send-email.ts supabase/config.toml
git commit -m "refactor: rename Procraft to App Template for template repo"
```

---

### Task 3: Update CLAUDE.md

**Files:**
- Modify: `CLAUDE.md`

**Step 1: Update root CLAUDE.md**

Change the heading and relevant references:

- Line 1: `# Procraft` → `# App Template`
- Line 5: Keep "Scalable web app foundation..." as-is (still accurate)
- Line 63: `- **Domain:** \`newsletter.procraft.ai\` (verified in Resend)` → `- **Domain:** Configure in \`.env.local\` via \`EMAIL_FROM\``

**Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: update CLAUDE.md for template repo naming"
```

---

### Task 4: Create setup.sh script

**Files:**
- Create: `setup.sh`

**Step 1: Write the setup script**

Create `setup.sh` with the following content:

```bash
#!/usr/bin/env bash
set -euo pipefail

if [ $# -eq 0 ]; then
  echo "Usage: ./setup.sh <app-name>"
  echo "Example: ./setup.sh my-cool-app"
  exit 1
fi

APP_NAME="$1"
# Convert to title case for display: my-cool-app → My Cool App
DISPLAY_NAME=$(echo "$APP_NAME" | sed 's/-/ /g' | sed 's/\b\(.\)/\u\1/g')
# First letter uppercase for logo
LOGO_LETTER=$(echo "$DISPLAY_NAME" | cut -c1)

echo "Setting up project: $DISPLAY_NAME ($APP_NAME)"
echo ""

# Files to update
FILES=(
  "package.json"
  "CLAUDE.md"
  "src/app/layout.tsx"
  "src/app/(marketing)/page.tsx"
  "src/components/app-sidebar.tsx"
  "src/components/mobile-header.tsx"
  "src/emails/welcome.tsx"
  "src/emails/components/layout.tsx"
  "trigger/send-email.ts"
  "supabase/config.toml"
)

for file in "${FILES[@]}"; do
  if [ -f "$file" ]; then
    # Replace display name (case-sensitive)
    sed -i "s/App Template/$DISPLAY_NAME/g" "$file"
    # Replace package/slug name
    sed -i "s/app-template/$APP_NAME/g" "$file"
  fi
done

# Update sidebar logo letter
sed -i "s/^\(\s*\)A$/\1$LOGO_LETTER/" "src/components/app-sidebar.tsx"

echo "Renamed project to: $DISPLAY_NAME"
echo ""

# Install dependencies (updates package-lock.json)
echo "Installing dependencies..."
npm install
echo ""

echo "Done! Next steps:"
echo ""
echo "  1. Start Supabase:     npx supabase start"
echo "  2. Copy env template:  cp .env.example .env.local"
echo "  3. Fill in .env.local with keys from 'npx supabase status'"
echo "  4. Apply migrations:   npx supabase db push"
echo "  5. Start dev servers:  npm run dev:all"
echo ""
echo "Services:"
echo "  App:              http://localhost:3000"
echo "  Supabase Studio:  http://localhost:54323"
echo "  Email (Inbucket): http://localhost:54324"
echo ""

# Self-destruct
rm -- "$0"
```

**Step 2: Make it executable**

Run: `chmod +x setup.sh`

**Step 3: Commit**

```bash
git add setup.sh
git commit -m "feat: add setup.sh for template project initialization"
```

---

### Task 5: Replace README with quick-start guide

**Files:**
- Modify: `README.md`

**Step 1: Write the new README**

Replace the entire contents of `README.md` with:

```markdown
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
```

**Step 2: Commit**

```bash
git add README.md
git commit -m "docs: replace README with template quick-start guide"
```

---

### Task 6: Enable GitHub Template (manual)

This is a manual step — not automated.

**Step 1: Go to the repo on GitHub**

Navigate to: `https://github.com/<your-username>/app-template/settings`

**Step 2: Check "Template repository"**

Under the repository name, check the **"Template repository"** checkbox and save.

This enables the **"Use this template"** button on the repo page.
