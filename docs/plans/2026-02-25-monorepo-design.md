# Monorepo Design: Next.js + Expo React Native

## Goal

Convert the current single-app repo into a Turborepo monorepo with:
- `apps/web/` — existing Next.js app (moved, unchanged internally)
- `apps/mobile/` — new Expo/React Native app
- `packages/shared/` — shared types, constants, validation
- Shared backend: same Supabase database, same Trigger.dev tasks

## Decision: Code Sharing Strategy

**Share logic, not UI.** Both apps use the same Supabase backend, same types, same validation, same constants. UI is completely independent (React DOM vs React Native).

## Directory Structure

```
procraft/
├── .env                    # Shared env vars
├── .env.example            # Documents all shared vars
├── .gitignore
├── package.json            # Root: npm workspaces + turbo scripts
├── turbo.json              # Pipeline config
├── tsconfig.base.json      # Shared TS compiler options
├── CLAUDE.md               # Root: explains monorepo as a whole
│
├── apps/
│   ├── web/                # Current Next.js app
│   │   ├── src/            # Unchanged
│   │   ├── package.json
│   │   ├── tsconfig.json   # Extends ../../tsconfig.base.json
│   │   ├── next.config.ts
│   │   ├── .env.local      # Web-only vars
│   │   ├── CLAUDE.md       # Web-specific patterns and conventions
│   │   └── ...
│   │
│   └── mobile/             # New Expo app
│       ├── app/            # Expo Router (file-based routing)
│       ├── components/
│       ├── package.json
│       ├── tsconfig.json   # Extends ../../tsconfig.base.json
│       ├── app.json        # Expo config
│       ├── .env.local      # Mobile-only vars
│       ├── CLAUDE.md       # Mobile-specific patterns and conventions
│       └── ...
│
├── packages/
│   └── shared/
│       ├── src/
│       │   ├── types/      # Supabase generated types, shared interfaces
│       │   ├── constants/  # APP_NAME, feature flags
│       │   └── index.ts    # Barrel export
│       ├── package.json    # name: "@procraft/shared"
│       ├── tsconfig.json
│       └── CLAUDE.md       # What goes here, what doesn't
│
├── supabase/               # Shared database (stays at root)
│   ├── migrations/
│   └── config.toml
│
└── trigger/                # Backend tasks (stays at root)
    ├── send-email.ts
    └── ...
```

## Environment Variables

| File | Scope | Example vars |
|------|-------|-------------|
| `.env` (root) | Shared | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_NAME` |
| `apps/web/.env.local` | Web-only | `NEXT_PUBLIC_SUPABASE_URL`, `TRIGGER_SECRET_KEY`, `RESEND_API_KEY` |
| `apps/mobile/.env.local` | Mobile-only | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` |

Root `.env` holds shared secrets. Each app's `.env.local` holds platform-specific vars. Turborepo's `turbo.json` declares env dependencies for cache correctness.

## Shared Package (`@procraft/shared`)

Start minimal, extract only when both apps need it:
- Generated Supabase database types
- Shared TypeScript interfaces (user profile shape, etc.)
- Constants (`APP_NAME`, shared config)
- Validation schemas (when/if Zod is added)

Both apps import: `import { Database } from "@procraft/shared"`

## CLAUDE.md Hierarchy

```
procraft/CLAUDE.md           # Monorepo overview, workspace commands, structure
├── apps/web/CLAUDE.md       # Web-specific: Next.js 16, proxy.ts, ShadCN, Tailwind v4
│   └── apps/web/src/...     # Existing contextual CLAUDE.md files (unchanged)
├── apps/mobile/CLAUDE.md    # Mobile-specific: Expo Router, NativeWind, RN patterns
├── packages/shared/CLAUDE.md # What belongs here, versioning, export conventions
├── supabase/CLAUDE.md       # Database conventions (if needed)
└── trigger/CLAUDE.md        # Background task conventions (if needed)
```

The root CLAUDE.md becomes a monorepo guide:
- How the repo is structured
- Which commands to run from where
- How env vars work (root shared vs app-specific)
- How to add a new package or app

The current CLAUDE.md content (web-specific patterns) moves to `apps/web/CLAUDE.md`. All existing contextual CLAUDE.md files inside `src/` stay exactly where they are relative to their code.

## Mobile App Tech Stack

| Area | Choice | Rationale |
|------|--------|-----------|
| Framework | Expo (managed workflow) | Easiest RN setup, OTA updates, EAS Build |
| Navigation | Expo Router | File-based routing, familiar from Next.js |
| Styling | NativeWind v4 | Tailwind for RN, same mental model as web |
| Auth | `@supabase/supabase-js` | Same auth, different client setup (AsyncStorage) |
| State | React state/context | Same as web, start simple |

## Impact on Existing Code

| Area | Change needed |
|------|--------------|
| All files in `src/` | **None** — moved but unchanged internally |
| `@/` import alias | **None** — resolves from app's own tsconfig |
| ShadCN components | **None** — web-only, stays in `apps/web/` |
| Supabase migrations | **None** — same database |
| Trigger.dev tasks | **Minor** — path update in `trigger.config.ts` |
| `package.json` deps | **Minor** — web keeps its deps, root gets workspace config |
| CI/CD | **Moderate** — needs workspace awareness |
| CLAUDE.md files | **Moderate** — reorganize into hierarchy, update root |

## Dev Workflow

```bash
# From root
npm run dev           # Starts all apps via turbo
npm run dev:web       # Just Next.js
npm run dev:mobile    # Just Expo

# Supabase (unchanged)
npx supabase start
npx supabase db push --local

# Trigger.dev
npm run dev:trigger

# Add a dependency to a specific app
npm install <pkg> -w apps/web
npm install <pkg> -w apps/mobile
```

## Risk Assessment

- **Low risk:** Moving files into `apps/web/` — no internal code changes
- **Low risk:** Adding `apps/mobile/` — greenfield, no conflicts
- **Medium risk:** Root config setup (workspaces, turbo, tsconfig) — needs testing
- **Medium risk:** Trigger.dev path resolution after restructure — needs verification
- **Low risk:** CLAUDE.md reorganization — documentation, not code
