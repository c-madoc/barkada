# Contextual Claude Docs — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Create a cross-project skill that manages contextual CLAUDE.md files throughout codebases, plus update Procraft's root CLAUDE.md with the convention.

**Architecture:** A single SKILL.md skill file installed globally (`~/.claude/skills/`). Two modes: create (draft + approve new CLAUDE.md files) and maintain (update existing ones after significant work). The root CLAUDE.md in each project acts as the entry point with a registry of local context files.

**Tech Stack:** Claude Code skills (SKILL.md format), Markdown

---

### Task 1: Initialize the skill directory

**Files:**
- Create: `~/.claude/skills/contextual-claude-docs/SKILL.md`

**Step 1: Create the skill directory**

Run: `mkdir -p ~/.claude/skills/contextual-claude-docs`

**Step 2: Write the SKILL.md file**

Write the following to `~/.claude/skills/contextual-claude-docs/SKILL.md`:

```markdown
---
name: contextual-claude-docs
description: Manage contextual CLAUDE.md files throughout a codebase. Use when (1) creating a new feature area, route group, or significant directory, (2) completing significant work that changes how an area works (new patterns, changed decisions, refactored relationships), (3) asked to "document this area" or "add context here", (4) starting work in an area — check for existing CLAUDE.md first. NOT for routine bug fixes, style tweaks, or trivial directories.
---

# Contextual Claude Docs

Manage a system of local CLAUDE.md files that capture architectural context not obvious from code alone. These files give Claude instant understanding of purpose, relationships, decisions, patterns, and gotchas in specific areas of the codebase.

## Two Modes

### Create Mode

Trigger: New feature area scaffolded, or user asks to document an area.

1. Read all code in the target directory to understand what exists
2. Read the root CLAUDE.md to understand project-wide conventions
3. Check for existing CLAUDE.md files in parent/sibling directories to avoid duplication
4. Draft a CLAUDE.md using the content formula below — only include sections that apply
5. Present the draft to the user for approval
6. Write the file
7. Update the root CLAUDE.md registry (the "Context files" list) with the new entry

### Maintain Mode

Trigger: Significant work completed that changes how an area works.

"Significant" means:
- Added or changed an architectural pattern
- Changed relationships between areas (new dependencies, removed coupling)
- Made a decision that isn't obvious from reading the code
- Refactored how data flows or state is managed

NOT significant (skip): bug fixes, adding a field, style changes, dependency bumps.

1. Check if a CLAUDE.md exists in the directory where work happened
2. If no CLAUDE.md exists and the area has grown complex enough, suggest creating one
3. If CLAUDE.md exists, read it and compare against what just changed
4. If any sections are now inaccurate or missing important new context, propose updates
5. Present changes to user for approval
6. Update the file in the same commit as the work
7. If the one-line description in the root registry is now inaccurate, update it too

## Content Formula

Use only sections that apply. Most files should be 10-30 lines.

```
# [Area Name]

## Purpose
What this area is and why it exists. 1-2 sentences.

## Relationships
- **Depends on:** What this area imports/uses from elsewhere
- **Depended on by:** What other areas import/use from here

## Decisions
Key architectural choices and WHY. Only things you can't infer from code.
- "[Decision]" — [Rationale]

## Patterns
Conventions specific to this area that differ from or extend project-wide patterns.
- [Pattern description]

## Gotchas
Non-obvious things that save 10+ minutes of debugging.
- [Gotcha description]
```

## What Stays OUT

- File listings (Claude can look)
- TODOs or current status (goes stale)
- API docs or type signatures (code is source of truth)
- Anything the code itself makes obvious
- Content that duplicates the root CLAUDE.md

## Placement Judgment

Create CLAUDE.md files where complexity warrants it:
- Route groups with specific layouts/data patterns
- Feature domains with business logic
- Library directories with non-obvious conventions
- Infrastructure directories with important setup context

Do NOT create for:
- Leaf directories with 1-2 simple files
- UI component libraries (e.g., `components/ui/`) that are just primitives
- Generated or config-only directories

## Root CLAUDE.md Convention

Every project using this system needs a "Contextual Documentation" section in its root CLAUDE.md. When creating the first local CLAUDE.md in a project that doesn't have this section yet, add it:

```
## Contextual Documentation

This project uses local CLAUDE.md files to capture architectural
context that isn't obvious from code alone.

**Before working in any directory, check for a CLAUDE.md there first.**
Read it before making changes. After significant work that changes
how an area works (new patterns, changed decisions, new relationships),
update the local CLAUDE.md in the same commit.

Do NOT document: file listings, TODOs, type signatures, or anything
obvious from reading the code. Only capture: purpose, relationships,
decisions (and why), patterns, and gotchas.

### Context files
- `path/to/CLAUDE.md` — One-line description
```

When adding or removing a local CLAUDE.md, always update this registry list.

## Session Start Behavior

When starting any work session in a project that uses this convention:

1. Read the root CLAUDE.md (this happens automatically)
2. Identify which area you'll be working in
3. Check the "Context files" registry for relevant local CLAUDE.md files
4. Read those files before making any changes
```

**Step 3: Verify the file was written correctly**

Run: `cat ~/.claude/skills/contextual-claude-docs/SKILL.md | head -5`
Expected: The YAML frontmatter with `name: contextual-claude-docs`

**Step 4: Commit (N/A — this is in the user's home directory, not a git repo)**

---

### Task 2: Update Procraft's root CLAUDE.md with the convention

**Files:**
- Modify: `CLAUDE.md` (project root)

**Step 1: Add the Contextual Documentation section**

Append to the end of the existing CLAUDE.md:

```markdown

## Contextual Documentation

This project uses local CLAUDE.md files to capture architectural context that isn't obvious from code alone.

**Before working in any directory, check for a CLAUDE.md there first.** Read it before making changes. After significant work that changes how an area works (new patterns, changed decisions, new relationships), update the local CLAUDE.md in the same commit.

Do NOT document: file listings, TODOs, type signatures, or anything obvious from reading the code. Only capture: purpose, relationships, decisions (and why), patterns, and gotchas.

### Context files

(None yet — files will be added here as areas are documented)
```

**Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: add contextual documentation convention to CLAUDE.md"
```

---

### Task 3: Create initial contextual CLAUDE.md for (auth) route group

**Files:**
- Create: `src/app/(auth)/CLAUDE.md`
- Read first: `src/app/(auth)/layout.tsx`, `src/app/(auth)/login/page.tsx`, `src/app/(auth)/signup/page.tsx`, `src/app/(auth)/callback/route.ts`
- Modify: `CLAUDE.md` (update registry)

**Step 1: Read all files in the auth route group**

Read the layout, login page, signup page, and callback route to understand the area.

**Step 2: Draft the CLAUDE.md**

Write a CLAUDE.md following the content formula. Expected content covers:
- Purpose: Auth pages (login, signup, callback)
- Relationships: Depends on `features/auth/actions.ts` for server actions, `lib/supabase/` for clients
- Decisions: Uses centered card layout, server action form submission (not client fetch), callback route for Supabase OAuth flow
- Patterns: Pages are thin wrappers around feature components, error/success via URL search params
- Gotchas: Callback route must remain a Route Handler (not a page), redirect logic in proxy.ts already handles authenticated users

**Step 3: Present draft to user for approval**

**Step 4: Write the file and update root CLAUDE.md registry**

Add to the Context files list:
```
- `src/app/(auth)/CLAUDE.md` — Auth pages, redirect logic, form patterns
```

**Step 5: Commit**

```bash
git add src/app/(auth)/CLAUDE.md CLAUDE.md
git commit -m "docs: add contextual CLAUDE.md for auth route group"
```

---

### Task 4: Create initial contextual CLAUDE.md for auth feature domain

**Files:**
- Create: `src/features/auth/CLAUDE.md`
- Read first: `src/features/auth/actions.ts`, `src/features/auth/components/login-form.tsx`, `src/features/auth/components/signup-form.tsx`
- Modify: `CLAUDE.md` (update registry)

**Step 1: Read all files in the auth feature**

Read the server actions and form components.

**Step 2: Draft the CLAUDE.md**

Expected content covers:
- Purpose: Auth business logic — server actions and form components
- Relationships: Used by `(auth)` route group pages, depends on `lib/supabase/server.ts`
- Decisions: Server actions (not API routes) for auth, components own their form markup
- Patterns: Actions use `formData` parameter, redirect on success, return error messages on failure
- Gotchas: Must use `getUser()` not `getSession()`, cookies use `getAll()`/`setAll()` only

**Step 3: Present draft to user for approval**

**Step 4: Write the file and update root CLAUDE.md registry**

Add to the Context files list:
```
- `src/features/auth/CLAUDE.md` — Server actions, Supabase auth conventions
```

**Step 5: Commit**

```bash
git add src/features/auth/CLAUDE.md CLAUDE.md
git commit -m "docs: add contextual CLAUDE.md for auth feature domain"
```

---

### Task 5: Create initial contextual CLAUDE.md for (dashboard) route group

**Files:**
- Create: `src/app/(dashboard)/CLAUDE.md`
- Read first: `src/app/(dashboard)/layout.tsx`, `src/app/(dashboard)/dashboard/page.tsx`, `src/components/app-sidebar.tsx`
- Modify: `CLAUDE.md` (update registry)

**Step 1: Read all files in the dashboard route group**

Read the layout, dashboard page, and sidebar component.

**Step 2: Draft the CLAUDE.md**

Expected content covers:
- Purpose: Protected app area behind auth
- Relationships: Layout depends on `app-sidebar.tsx`, pages depend on `lib/supabase/server.ts` for user data
- Decisions: Sidebar layout with ShadCN Sidebar component, user data fetched server-side in pages
- Patterns: Every page is server-component-first, fetches user via `getUser()`, sidebar handles navigation
- Gotchas: Protected by proxy.ts redirect — don't add separate auth checks in pages (proxy handles it)

**Step 3: Present draft to user for approval**

**Step 4: Write the file and update root CLAUDE.md registry**

Add to the Context files list:
```
- `src/app/(dashboard)/CLAUDE.md` — Protected layout, sidebar, data loading
```

**Step 5: Commit**

```bash
git add src/app/(dashboard)/CLAUDE.md CLAUDE.md
git commit -m "docs: add contextual CLAUDE.md for dashboard route group"
```

---

### Task 6: Validate the complete system

**Step 1: Verify all CLAUDE.md files exist**

Run: `find . -name "CLAUDE.md" -not -path "./node_modules/*"`

Expected:
```
./CLAUDE.md
./src/app/(auth)/CLAUDE.md
./src/app/(dashboard)/CLAUDE.md
./src/features/auth/CLAUDE.md
```

**Step 2: Verify root registry matches actual files**

Read root CLAUDE.md and confirm the Context files list has exactly the three local files.

**Step 3: Verify the skill is installed**

Run: `cat ~/.claude/skills/contextual-claude-docs/SKILL.md | head -3`

Expected: YAML frontmatter present.

**Step 4: Final commit if any cleanup needed**
