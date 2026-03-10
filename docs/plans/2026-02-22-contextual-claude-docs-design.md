# Contextual Claude Docs — Skill Design

**Date:** 2026-02-22
**Status:** Approved

## Problem

When Claude Code starts a session, it only reads the root CLAUDE.md. It has no local context about specific areas of the codebase — the architectural decisions, patterns, relationships, and gotchas that aren't obvious from reading code. This leads to:

- **Architecture amnesia** — Claude doesn't know *why* things are built the way they are
- **Onboarding friction** — Claude has to read a lot of code to understand how an area works
- **Convention drift** — Claude makes choices inconsistent with established local patterns

## Solution

A cross-project skill (`contextual-claude-docs`) that manages a system of local CLAUDE.md files throughout a codebase, plus a root CLAUDE.md convention that makes Claude aware the system exists.

## Design

### Content Formula

Every local CLAUDE.md uses only the sections that apply:

- **Purpose** — What this area is and why it exists. 1-2 sentences.
- **Relationships** — What it depends on, what depends on it.
- **Decisions** — Key architectural choices and *why*. Things you can't infer from code.
- **Patterns** — Conventions specific to this area.
- **Gotchas** — Non-obvious traps that save 10+ minutes.

**Excluded:** File listings, TODOs, current status, API docs, type signatures — anything the code makes obvious or that goes stale quickly.

**Size:** 10-30 lines. If longer, the area may need splitting or the doc includes too much.

### Placement

CLAUDE.md files go wherever a directory has enough complexity to warrant local context. No fixed rules — the skill uses judgment. Examples: route groups, feature domains, library directories. Not for trivial directories like `components/ui/` (ShadCN primitives).

### Root CLAUDE.md Convention

The root CLAUDE.md gets a section that:

1. **Declares the convention** — Tells Claude local CLAUDE.md files exist
2. **Defines the workflow** — Check for them before working, update after significant changes
3. **Lists the registry** — Pointers to every local CLAUDE.md with one-line descriptions

```markdown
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
- `src/app/(auth)/CLAUDE.md` — Auth flow, redirect logic, form patterns
- `src/features/auth/CLAUDE.md` — Server actions, Supabase auth conventions
```

### Skill: contextual-claude-docs

**Type:** Flexible, cross-project.

**Two modes:**

#### Create mode

Triggered when scaffolding a new area or explicitly asked.

1. Read the code in the target directory
2. Draft a CLAUDE.md using the content formula (only applicable sections)
3. Present draft to user for approval
4. Write the file and update the root CLAUDE.md registry

#### Maintain mode

Triggered after significant work that changes how an area works.

1. Read the existing local CLAUDE.md
2. Compare against what changed — are any sections now inaccurate?
3. If updates needed, propose changes to user
4. Update the file in the same commit as the work

**"Significant work" means:**
- Added or changed a pattern
- Changed relationships between areas
- Made an architectural decision not obvious from code

**Not triggered by:** Routine bug fixes, adding a field, style tweaks.

**The skill does NOT:**
- Auto-create files without user approval
- Update docs for routine changes
- Duplicate info already in root CLAUDE.md
- Create files for trivial directories
