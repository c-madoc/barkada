# Content Version History Design

## Overview

Add version history to the content page editor so admins can view, name, restore, and delete previous versions of content pages.

## Database

New table `content_page_versions`:

| Column | Type | Notes |
|--------|------|-------|
| `id` | `uuid` (PK) | Default `gen_random_uuid()` |
| `slug` | `text` (FK -> content_pages) | Which page, ON DELETE CASCADE |
| `version_number` | `integer` | Auto-incrementing per slug |
| `name` | `text` | Display name, defaults to "v{n}" |
| `content` | `text` | HTML snapshot |
| `created_at` | `timestamptz` | Default `now()` |
| `created_by` | `uuid` (FK -> profiles) | ON DELETE SET NULL |

- Unique constraint on `(slug, version_number)`
- RLS: admin-only for all operations (SELECT, INSERT, UPDATE, DELETE)
- No public access needed

## Save Flow

1. Admin clicks "Save changes"
2. Server action updates `content_pages` (existing behavior)
3. Server action inserts into `content_page_versions` with next version number
4. Version number = `COALESCE(MAX(version_number), 0) + 1` for that slug
5. Default name = `"v{version_number}"`

## Restore Flow

1. Admin clicks "Restore" on a version
2. Server action copies version content into `content_pages`
3. Creates a NEW version entry with name "Restored from v{n}"
4. Non-destructive: all previous versions remain

## Rename Flow

1. Admin clicks version name to edit inline
2. Server action updates the `name` column on that version row

## Delete Flow

1. Admin clicks delete on a version
2. Confirmation dialog appears
3. Server action deletes the version row
4. Does NOT affect current published content

## UI Changes

The content editor gains a version history panel:

- Collapsible section below the editor
- Lists versions: name, date, who saved, with actions
- Actions per version: Rename (inline edit), Restore (with confirmation), Delete (with confirmation), Preview (read-only view)
- Versions listed newest-first

## Seed Existing Content

Migration seeds v1 for any content pages that already have content, preserving current state as the first version.

## What Stays the Same

- Public pages read from `content_pages` directly (no join, no performance change)
- Editor save UX unchanged (button works the same, just also creates versions)
- Existing content page definitions in `content-pages.ts` unchanged
