# Monorepo Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Convert the current single-app repo into a Turborepo monorepo with Next.js web app, Expo mobile app, and shared package.

**Architecture:** Turborepo on top of npm workspaces. Current Next.js app moves to `apps/web/` unchanged internally. New Expo app at `apps/mobile/`. Shared types/constants in `packages/shared/`. Supabase and Trigger.dev stay at repo root. Root `.env` for shared vars, per-app `.env.local` for app-specific vars.

**Tech Stack:** Turborepo, npm workspaces, Next.js 16, Expo/React Native, Expo Router, NativeWind v4, Supabase, Trigger.dev v3

**Design doc:** `docs/plans/2026-02-25-monorepo-design.md`

---

### Task 1: Create Root Monorepo Configuration

**Files:**
- Create: `package.json` (new root — current one moves in Task 2)
- Create: `turbo.json`
- Create: `tsconfig.base.json`

**Step 1: Create root `package.json`**

Create a new file at project root (this will replace the current one after the move in Task 2):

```json
{
  "name": "procraft",
  "private": true,
  "workspaces": [
    "apps/*",
    "packages/*"
  ],
  "scripts": {
    "dev": "turbo dev",
    "dev:web": "turbo dev --filter=web",
    "dev:mobile": "turbo dev --filter=mobile",
    "dev:trigger": "npx trigger.dev@latest dev",
    "dev:all": "npx concurrently --kill-others \"turbo dev\" \"npm run dev:trigger\"",
    "build": "turbo build",
    "build:web": "turbo build --filter=web",
    "lint": "turbo lint",
    "typecheck": "turbo typecheck"
  },
  "devDependencies": {
    "concurrently": "^9.2.1",
    "turbo": "^2"
  }
}
```

**Step 2: Create `turbo.json`**

```json
{
  "$schema": "https://turbo.build/schema.json",
  "globalDependencies": [".env"],
  "globalEnv": [
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "APP_NAME"
  ],
  "tasks": {
    "dev": {
      "cache": false,
      "persistent": true
    },
    "build": {
      "dependsOn": ["^build"],
      "outputs": [".next/**", "!.next/cache/**", "dist/**"],
      "env": [
        "NEXT_PUBLIC_*",
        "EXPO_PUBLIC_*"
      ]
    },
    "lint": {
      "dependsOn": ["^build"]
    },
    "typecheck": {
      "dependsOn": ["^build"]
    }
  }
}
```

**Step 3: Create `tsconfig.base.json`**

```json
{
  "compilerOptions": {
    "target": "ES2017",
    "lib": ["esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "incremental": true
  },
  "exclude": ["node_modules"]
}
```

**Step 4: Commit**

```bash
git add turbo.json tsconfig.base.json
git commit -m "chore: add root monorepo config (turbo, base tsconfig)"
```

Note: Root `package.json` will be committed in Task 2 after the move, since we need to replace the current one.

---

### Task 2: Move Current App to `apps/web/`

This is the biggest task. We move all web-app files into `apps/web/` while keeping `supabase/`, `trigger/`, `docs/`, and root configs at the repo root.

**Files to move into `apps/web/`:**
- `src/` (entire directory)
- `public/` (entire directory)
- `next.config.ts`
- `postcss.config.mjs`
- `eslint.config.mjs`
- `components.json`
- `next-env.d.ts`
- `.env.local` → `apps/web/.env.local`

**Files that stay at root:**
- `supabase/` (shared database)
- `trigger/` (backend tasks)
- `trigger.config.ts` (Trigger.dev config)
- `docs/` (documentation)
- `.claude/` (Claude config)
- `.mcp.json` (MCP config)
- `.gitignore` (will be updated)
- `README.md`
- `setup.sh`

**Step 1: Create directory structure**

```bash
mkdir -p apps/web
```

**Step 2: Move web app files**

```bash
# Move app source and assets
git mv src apps/web/src
git mv public apps/web/public

# Move web-specific config
git mv next.config.ts apps/web/next.config.ts
git mv postcss.config.mjs apps/web/postcss.config.mjs
git mv eslint.config.mjs apps/web/eslint.config.mjs
git mv components.json apps/web/components.json
```

Also move (not tracked by git, so use regular mv):
```bash
mv .env.local apps/web/.env.local 2>/dev/null || true
mv next-env.d.ts apps/web/next-env.d.ts 2>/dev/null || true
mv tsconfig.tsbuildinfo apps/web/tsconfig.tsbuildinfo 2>/dev/null || true
```

**Step 3: Create `apps/web/package.json`**

This is the current `package.json` content adapted for the workspace:

```json
{
  "name": "web",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@procraft/shared": "*",
    "@react-email/components": "^1.0.8",
    "@supabase/ssr": "^0.8.0",
    "@supabase/supabase-js": "^2.97.0",
    "@tailwindcss/typography": "^0.5.19",
    "@tiptap/extension-link": "^3.20.0",
    "@tiptap/extension-placeholder": "^3.20.0",
    "@tiptap/pm": "^3.20.0",
    "@tiptap/react": "^3.20.0",
    "@tiptap/starter-kit": "^3.20.0",
    "@trigger.dev/sdk": "^4.4.1",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "isomorphic-dompurify": "^2.36.0",
    "lucide-react": "^0.575.0",
    "next": "16.1.6",
    "next-themes": "^0.4.6",
    "radix-ui": "^1.4.3",
    "react": "19.2.3",
    "react-dom": "19.2.3",
    "resend": "^6.9.2",
    "sonner": "^2.0.7",
    "tailwind-merge": "^3.5.0",
    "vaul": "^1.1.2"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "^4",
    "@types/node": "^20",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "eslint": "^9",
    "eslint-config-next": "16.1.6",
    "shadcn": "^3.8.5",
    "tailwindcss": "^4",
    "tw-animate-css": "^1.4.0",
    "typescript": "^5"
  }
}
```

**Step 4: Create `apps/web/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["dom", "dom.iterable", "esnext"],
    "plugins": [
      {
        "name": "next"
      }
    ],
    "paths": {
      "@/*": ["./src/*"],
      "@procraft/shared": ["../../packages/shared/src/index.ts"]
    }
  },
  "include": [
    "next-env.d.ts",
    "**/*.ts",
    "**/*.tsx",
    ".next/types/**/*.ts",
    ".next/dev/types/**/*.ts",
    "**/*.mts"
  ],
  "exclude": ["node_modules"]
}
```

**Step 5: Replace root `package.json`**

Delete the old `package.json` and write the new root one (from Task 1, Step 1). Then delete `package-lock.json` — it will be regenerated.

```bash
rm package.json package-lock.json
```

Then write the root `package.json` from Task 1 Step 1.

**Step 6: Update root `tsconfig.json`**

Delete the old `tsconfig.json` — it's been replaced by `tsconfig.base.json` and `apps/web/tsconfig.json`.

```bash
git rm tsconfig.json
```

**Step 7: Update `trigger.config.ts`**

The trigger config stays at root but now needs to point to the trigger directory (unchanged path since trigger/ stays at root):

```typescript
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

No change needed — trigger/ is still at root relative to `trigger.config.ts`.

**Step 8: Update `.gitignore`**

Add monorepo-specific entries:

```gitignore
# See https://help.github.com/articles/ignoring-files/ for more about ignoring files.

# dependencies
node_modules

# testing
/coverage

# next.js
.next/
/out/

# production
/build

# misc
.DS_Store
*.pem

# debug
npm-debug.log*
yarn-debug.log*
yarn-error.log*
.pnpm-debug.log*

# env files
.env*
!.env.example

# worktrees
.worktrees/

# vercel
.vercel

# typescript
*.tsbuildinfo
next-env.d.ts

# turbo
.turbo
```

Key changes: removed leading `/` from `node_modules` and `.next/` so they match in any workspace, added `.turbo`.

**Step 9: Update `components.json` path**

The file is now at `apps/web/components.json`. The css path needs updating:

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": true,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/app/globals.css",
    "baseColor": "neutral",
    "cssVariables": true,
    "prefix": ""
  },
  "iconLibrary": "lucide",
  "rtl": false,
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "registries": {}
}
```

No change needed — the path `src/app/globals.css` is relative to `components.json`'s location which is now `apps/web/`.

**Step 10: Commit**

```bash
git add -A
git commit -m "chore: move web app to apps/web/ for monorepo structure"
```

---

### Task 3: Create Shared Package

**Files:**
- Create: `packages/shared/package.json`
- Create: `packages/shared/tsconfig.json`
- Create: `packages/shared/src/index.ts`
- Create: `packages/shared/src/constants.ts`
- Create: `packages/shared/src/types/index.ts`

**Step 1: Create directory structure**

```bash
mkdir -p packages/shared/src/types
```

**Step 2: Create `packages/shared/package.json`**

```json
{
  "name": "@procraft/shared",
  "version": "0.0.0",
  "private": true,
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "lint": "echo 'No linting configured yet'"
  },
  "devDependencies": {
    "typescript": "^5"
  }
}
```

**Step 3: Create `packages/shared/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*.ts"],
  "exclude": ["node_modules", "dist"]
}
```

**Step 4: Create `packages/shared/src/constants.ts`**

Extract shared constants. `APP_NAME` is the first candidate:

```typescript
/**
 * App name from environment variable.
 * In Next.js: reads NEXT_PUBLIC_APP_NAME
 * In Expo: reads EXPO_PUBLIC_APP_NAME
 * Fallback: reads APP_NAME from root .env
 */
export const APP_NAME =
  // Next.js public env
  (typeof process !== "undefined" &&
    (process.env as Record<string, string | undefined>)
      .NEXT_PUBLIC_APP_NAME) ||
  // Expo public env
  (typeof process !== "undefined" &&
    (process.env as Record<string, string | undefined>)
      .EXPO_PUBLIC_APP_NAME) ||
  // Generic fallback
  (typeof process !== "undefined" &&
    (process.env as Record<string, string | undefined>).APP_NAME) ||
  "App Template";
```

**Step 5: Create `packages/shared/src/types/index.ts`**

Placeholder for shared types (will be populated as needed):

```typescript
/**
 * Shared type definitions.
 * Add Supabase generated types and shared interfaces here
 * when both web and mobile apps need them.
 */

export type {};
```

**Step 6: Create `packages/shared/src/index.ts`**

```typescript
export { APP_NAME } from "./constants";
export type {} from "./types";
```

**Step 7: Commit**

```bash
git add packages/
git commit -m "chore: add @procraft/shared package scaffold"
```

---

### Task 4: Set Up Environment Variable Hierarchy

**Files:**
- Create: `.env.example` (root — shared vars template)
- Modify: `apps/web/.env.local` (if exists)
- Create: `apps/web/.env.example`

**Step 1: Create root `.env.example`**

```bash
# ===========================================
# Shared Environment Variables (Root)
# ===========================================
# These are available to all apps and packages.
# Copy to .env and fill in values.
#
# App-specific vars go in apps/<app>/.env.local

# App
APP_NAME="App Template"

# Supabase (shared database)
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

**Step 2: Create `apps/web/.env.example`**

```bash
# ===========================================
# Web App Environment Variables
# ===========================================
# Copy to .env.local and fill in values.
# Shared vars (Supabase, APP_NAME) are in root .env

# Next.js public vars (available in browser)
NEXT_PUBLIC_APP_NAME="${APP_NAME}"
NEXT_PUBLIC_SUPABASE_URL="${SUPABASE_URL}"
NEXT_PUBLIC_SUPABASE_ANON_KEY="${SUPABASE_ANON_KEY}"

# Trigger.dev
TRIGGER_SECRET_KEY=your-trigger-secret
TRIGGER_PROJECT_REF=your-trigger-project-ref

# Email (Resend)
RESEND_API_KEY=your-resend-api-key
EMAIL_FROM="App Template <noreply@yourdomain.com>"
```

**Step 3: Delete old root `.env.example`**

```bash
git rm .env.example
```

The new one replaces it.

**Step 4: Commit**

```bash
git add .env.example apps/web/.env.example
git commit -m "chore: set up root and per-app env variable templates"
```

---

### Task 5: Install Dependencies and Verify Web App

**Step 1: Install all workspace dependencies**

```bash
npm install
```

This creates a root `node_modules/` with hoisted deps and per-workspace symlinks.

**Step 2: Verify the web app builds**

```bash
npm run build:web
```

Expected: Next.js build succeeds with no errors.

**Step 3: Verify the web app dev server starts**

```bash
npm run dev:web
```

Expected: Next.js dev server starts on port 3000.

**Step 4: Fix any import resolution issues**

If there are errors, they'll likely be:
- Path alias `@/` not resolving → check `apps/web/tsconfig.json` paths
- Shared package not found → check workspace symlink in `node_modules/@procraft/shared`

**Step 5: Commit lock file**

```bash
git add package-lock.json
git commit -m "chore: regenerate lockfile for monorepo workspaces"
```

---

### Task 6: Create Expo Mobile App

**Step 1: Create the Expo app**

```bash
cd apps
npx create-expo-app@latest mobile --template blank-typescript
cd ..
```

**Step 2: Install Expo Router**

```bash
npm install expo-router expo-linking expo-constants expo-status-bar -w mobile
```

**Step 3: Install NativeWind (Tailwind for React Native)**

```bash
npm install nativewind tailwindcss@^3 -w mobile
npm install --save-dev nativewind/babel -w mobile 2>/dev/null || true
```

Note: NativeWind v4 setup may vary — follow latest docs at time of implementation.

**Step 4: Install Supabase client**

```bash
npm install @supabase/supabase-js @react-native-async-storage/async-storage -w mobile
```

**Step 5: Add shared package dependency**

Edit `apps/mobile/package.json` to add:

```json
{
  "dependencies": {
    "@procraft/shared": "*"
  }
}
```

Then run `npm install`.

**Step 6: Create `apps/mobile/tsconfig.json`**

If not already created by Expo, update it to extend the base:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["esnext"],
    "jsx": "react-native",
    "paths": {
      "@procraft/shared": ["../../packages/shared/src/index.ts"]
    }
  },
  "include": ["**/*.ts", "**/*.tsx", ".expo/types/**/*.ts", "expo-env.d.ts"]
}
```

**Step 7: Add scripts to `apps/mobile/package.json`**

Ensure these scripts exist:

```json
{
  "scripts": {
    "dev": "expo start",
    "build": "echo 'Use EAS Build for production builds'",
    "lint": "echo 'No linting configured yet'",
    "typecheck": "tsc --noEmit"
  }
}
```

**Step 8: Verify mobile app starts**

```bash
npm run dev:mobile
```

Expected: Expo dev server starts and shows QR code.

**Step 9: Commit**

```bash
git add apps/mobile/
git commit -m "feat: add Expo mobile app scaffold"
```

---

### Task 7: Reorganize CLAUDE.md Files

**Files:**
- Rewrite: `CLAUDE.md` (root — monorepo overview)
- Create: `apps/web/CLAUDE.md` (moved from root, web-specific content)
- Create: `apps/mobile/CLAUDE.md` (new, mobile-specific)
- Create: `packages/shared/CLAUDE.md` (new, shared package conventions)
- Unchanged: All existing CLAUDE.md files inside `apps/web/src/` (they moved with src/)

**Step 1: Create `apps/web/CLAUDE.md`**

Move the current root CLAUDE.md content here (it's all web-specific). Adjust paths to be relative to `apps/web/`. Key changes:
- Update "Key Architecture" paths: `src/features/<domain>/` stays the same (relative)
- Update "Commands" section to note running from root vs from `apps/web/`
- Remove monorepo-level info (that goes in root)

**Step 2: Create new root `CLAUDE.md`**

```markdown
# Procraft Monorepo

## Overview

Monorepo containing a web app, mobile app, and shared packages. Built on Turborepo + npm workspaces.

## Structure

- `apps/web/` — Next.js 16 web application
- `apps/mobile/` — Expo/React Native mobile application
- `packages/shared/` — Shared types, constants, and utilities (`@procraft/shared`)
- `supabase/` — Database migrations and config (shared)
- `trigger/` — Background tasks via Trigger.dev (shared)
- `docs/` — Design docs and implementation plans

## App Name

The app name is controlled by environment variables. Import from the shared package:

\`\`\`ts
import { APP_NAME } from "@procraft/shared";
\`\`\`

## Commands

Run from the repo root:

| Command | Description |
|---------|-------------|
| `npm run dev` | Start all apps |
| `npm run dev:web` | Start web app only |
| `npm run dev:mobile` | Start mobile app only |
| `npm run dev:trigger` | Start Trigger.dev dev server |
| `npm run dev:all` | Start all apps + Trigger.dev |
| `npm run build` | Build all apps |
| `npm run build:web` | Build web app only |
| `npx supabase start` | Start local Supabase |
| `npx supabase stop` | Stop local Supabase |
| `npx supabase db push --local` | Apply migrations locally |

Install deps for a specific workspace:
\`\`\`bash
npm install <pkg> -w apps/web
npm install <pkg> -w apps/mobile
npm install <pkg> -w packages/shared
\`\`\`

## Environment Variables

| File | Scope |
|------|-------|
| `.env` (root) | Shared: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `APP_NAME` |
| `apps/web/.env.local` | Web-only: `NEXT_PUBLIC_*`, Trigger keys, Resend keys |
| `apps/mobile/.env.local` | Mobile-only: `EXPO_PUBLIC_*` |

## Database

- Local Supabase: `postgresql://postgres:postgres@127.0.0.1:54322/postgres`
- Studio: http://127.0.0.1:54323

## Shared Package (`@procraft/shared`)

Both apps import shared code:
\`\`\`ts
import { APP_NAME } from "@procraft/shared";
\`\`\`

Only add things here when BOTH apps need them. Start lean.

## Contextual Documentation

Each area has its own CLAUDE.md with architectural context:
- `apps/web/CLAUDE.md` — Web app patterns, Next.js 16 conventions
- `apps/mobile/CLAUDE.md` — Mobile app patterns, Expo/RN conventions
- `packages/shared/CLAUDE.md` — Shared package conventions
- `apps/web/src/app/CLAUDE.md` — Page layouts, spacing
- `apps/web/src/components/CLAUDE.md` — Component patterns
- `apps/web/src/features/auth/CLAUDE.md` — Auth conventions

**Read the local CLAUDE.md before working in any directory.**
```

**Step 3: Create `apps/mobile/CLAUDE.md`**

```markdown
# Mobile App (Expo/React Native)

## Overview

React Native mobile app built with Expo, sharing the same Supabase backend as the web app.

## Tech Stack

- **Framework:** Expo (managed workflow)
- **Navigation:** Expo Router (file-based)
- **Styling:** NativeWind v4 (Tailwind for React Native)
- **Auth:** Supabase Auth via `@supabase/supabase-js` + AsyncStorage
- **State:** React state/context

## Key Patterns

- File-based routing via Expo Router (similar to Next.js App Router)
- Shared types and constants imported from `@procraft/shared`
- Platform-specific Supabase client (uses AsyncStorage, not cookies)
- NativeWind for styling — same Tailwind class names as web where possible

## Commands

From repo root:
- `npm run dev:mobile` — Start Expo dev server

## Auth

Mobile auth uses `@supabase/supabase-js` directly with `AsyncStorage` for session persistence. This is different from the web app which uses `@supabase/ssr` with cookie-based sessions.
```

**Step 4: Create `packages/shared/CLAUDE.md`**

```markdown
# Shared Package (`@procraft/shared`)

## Purpose

Code shared between the web and mobile apps. Import as `@procraft/shared`.

## What belongs here

- Supabase generated database types
- Shared TypeScript interfaces
- Constants (APP_NAME, feature flags)
- Validation schemas (Zod, when added)
- Utility functions used by both apps

## What does NOT belong here

- UI components (React DOM and React Native are incompatible)
- Platform-specific code (cookies, AsyncStorage, etc.)
- App-specific business logic
- Anything only one app uses

## Convention

Export everything from `src/index.ts`. Keep the barrel export updated.
```

**Step 5: Commit**

```bash
git add CLAUDE.md apps/web/CLAUDE.md apps/mobile/CLAUDE.md packages/shared/CLAUDE.md
git commit -m "docs: reorganize CLAUDE.md files for monorepo structure"
```

---

### Task 8: Update `apps/web/src/lib/config.ts` to Use Shared Package

**Files:**
- Modify: `apps/web/src/lib/config.ts`

**Step 1: Read current config.ts**

Check the current implementation of `APP_NAME` in `src/lib/config.ts`.

**Step 2: Update to re-export from shared**

```typescript
// Re-export shared constants
export { APP_NAME } from "@procraft/shared";
```

This keeps all existing `import { APP_NAME } from "@/lib/config"` imports working without changes throughout the web app.

**Step 3: Verify no other exports in config.ts are needed**

If `config.ts` has other web-specific exports, keep them alongside the re-export.

**Step 4: Commit**

```bash
git add apps/web/src/lib/config.ts
git commit -m "refactor: re-export APP_NAME from shared package"
```

---

### Task 9: Update `setup.sh` for Monorepo

**Files:**
- Modify: `setup.sh`

**Step 1: Update setup.sh**

The script needs to know files are now in `apps/web/`:

```bash
#!/usr/bin/env bash
set -euo pipefail

if [ $# -eq 0 ]; then
  echo "Usage: ./setup.sh <app-name>"
  echo "Example: ./setup.sh my-cool-app"
  exit 1
fi

APP_NAME="$1"
DISPLAY_NAME=$(echo "$APP_NAME" | tr '-' ' ' | awk '{for(i=1;i<=NF;i++) $i=toupper(substr($i,1,1)) tolower(substr($i,2))}1')
LOGO_LETTER=$(echo "$DISPLAY_NAME" | cut -c1)

echo "Setting up project: $DISPLAY_NAME ($APP_NAME)"
echo ""

if sed --version >/dev/null 2>&1; then
  SED_INPLACE=(sed -i)
else
  SED_INPLACE=(sed -i '')
fi

# Updated paths for monorepo structure
FILES=(
  "package.json"
  "CLAUDE.md"
  "apps/web/src/app/layout.tsx"
  "apps/web/src/app/(marketing)/page.tsx"
  "apps/web/src/components/app-sidebar.tsx"
  "apps/web/src/components/mobile-header.tsx"
  "apps/web/src/emails/welcome.tsx"
  "apps/web/src/emails/components/layout.tsx"
  "packages/shared/src/constants.ts"
  "trigger/send-email.ts"
  "supabase/config.toml"
)

for file in "${FILES[@]}"; do
  if [ -f "$file" ]; then
    "${SED_INPLACE[@]}" "s/App Template/$DISPLAY_NAME/g" "$file"
    "${SED_INPLACE[@]}" "s/app-template/$APP_NAME/g" "$file"
  fi
done

awk -v letter="$LOGO_LETTER" '/bg-primary/{found=1; print; next} found && /^[[:space:]]*[A-Z][[:space:]]*$/{sub(/[A-Z]/, letter); found=0} {print}' "apps/web/src/components/app-sidebar.tsx" > tmp_sidebar && mv tmp_sidebar "apps/web/src/components/app-sidebar.tsx"

echo "Renamed project to: $DISPLAY_NAME"
echo ""

echo "Installing dependencies..."
npm install --silent
echo ""

echo "Done! Next steps:"
echo ""
echo "  1. Start Supabase:     npx supabase start"
echo "  2. Copy env templates: cp .env.example .env"
echo "                         cp apps/web/.env.example apps/web/.env.local"
echo "  3. Fill in env files with keys from 'npx supabase status'"
echo "  4. Apply migrations:   npx supabase db push"
echo "  5. Start dev servers:  npm run dev:all"
echo ""
echo "Services:"
echo "  Web App:          http://localhost:3000"
echo "  Supabase Studio:  http://localhost:54323"
echo "  Email (Inbucket): http://localhost:54324"
echo ""

rm -- "$0"
```

**Step 2: Commit**

```bash
git add setup.sh
git commit -m "chore: update setup.sh for monorepo file paths"
```

---

### Task 10: Final Verification

**Step 1: Clean install**

```bash
rm -rf node_modules apps/web/node_modules apps/mobile/node_modules packages/shared/node_modules
npm install
```

**Step 2: Verify web app builds**

```bash
npm run build:web
```

**Step 3: Verify web app dev server**

```bash
npm run dev:web
```

Open http://localhost:3000 and verify the app works.

**Step 4: Verify mobile app starts**

```bash
npm run dev:mobile
```

Verify Expo dev server starts.

**Step 5: Verify turbo commands**

```bash
npx turbo build
npx turbo typecheck
```

**Step 6: Verify Supabase still works**

```bash
npx supabase start
npx supabase status
```

**Step 7: Final commit if any fixes were needed**

```bash
git add -A
git commit -m "chore: monorepo setup complete — verified all apps build and run"
```

---

## Task Summary

| Task | Description | Risk | Effort |
|------|-------------|------|--------|
| 1 | Root monorepo config | Low | Small |
| 2 | Move web app to apps/web/ | Medium | Medium |
| 3 | Create shared package | Low | Small |
| 4 | Environment variable hierarchy | Low | Small |
| 5 | Install deps and verify web | Medium | Small |
| 6 | Create Expo mobile app | Low | Medium |
| 7 | Reorganize CLAUDE.md files | Low | Medium |
| 8 | Update config.ts for shared | Low | Small |
| 9 | Update setup.sh | Low | Small |
| 10 | Final verification | Low | Small |

**Total: ~10 tasks, no existing application code changes.**
