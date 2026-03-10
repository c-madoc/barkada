# Content Management System Design

## Summary

Admin-managed content pages (Privacy Policy, Terms of Service, Cookie Policy, Acceptable Use Policy) with a TipTap rich text editor in admin settings and public-facing pages that render the saved content.

## Decisions

- **Fixed slugs in code** — Content page types are defined as a code constant, not dynamically created by admins. Adding a new type requires a code change + seed migration.
- **Dedicated `content_pages` table** — Not reusing `app_settings`. Content is not settings; a purpose-built table allows proper schema, metadata, and future extensibility.
- **TipTap editor** — Rich WYSIWYG editing experience. Stores HTML (TipTap's native output), no markdown conversion layer.
- **Save = live** — No draft/published workflow. Saving immediately updates the public page.
- **Dropdown selector in admin** — Single editor page with a dropdown to switch between content pages, not separate sub-nav items per page.
- **Dynamic public route** — `[slug]` catch route under `(marketing)` with `generateStaticParams` for the fixed slug list.

## Database

### Table: `content_pages`

| Column | Type | Notes |
|--------|------|-------|
| `slug` | `text` PRIMARY KEY | e.g., `privacy-policy` |
| `title` | `text NOT NULL` | Display title |
| `content` | `text NOT NULL DEFAULT ''` | HTML from TipTap |
| `updated_at` | `timestamptz` | Auto-updated |
| `updated_by` | `uuid` FK to profiles | Last editor |

### RLS

- Public read (SELECT for all)
- Admin-only write (INSERT, UPDATE, DELETE)

### Seed Data

Migration seeds rows for all fixed slugs with empty content.

## Fixed Slugs

Defined in `src/features/content/content-pages.ts`:

| Slug | Title |
|------|-------|
| `privacy-policy` | Privacy Policy |
| `terms-of-service` | Terms of Service |
| `cookie-policy` | Cookie Policy |
| `acceptable-use` | Acceptable Use Policy |

## Admin UI

**Route:** `/admin/settings/content`

**Components:**
- Dropdown (`Select`) to pick content page
- TipTap rich text editor with toolbar (bold, italic, headings, lists, blockquote, link)
- Save button, "Last updated by X at Y" display
- TipTap extensions: StarterKit, Link, Placeholder

**Navigation:** "Content" item added to `AdminSettingsNav` with `FileText` icon.

## Public Pages

**Route:** `src/app/(marketing)/[slug]/page.tsx`

- `generateStaticParams` returns fixed slug list
- Fetches content from `content_pages` by slug
- Renders HTML in a `prose` container (`@tailwindcss/typography`)
- Marketing layout: `max-w-4xl mx-auto px-4 sm:px-6 lg:px-8`
- Empty state: "This page is coming soon"
- Unknown slugs: `notFound()`

## Feature Structure

```
src/features/content/
├── components/
│   └── content-editor.tsx    # TipTap editor + dropdown + save (client component)
├── actions.ts                # updateContentPage() server action
├── queries.ts                # getContentPage(), getContentPages()
└── content-pages.ts          # Fixed slug definitions
```

## Dependencies

- `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/pm` — TipTap core
- `@tiptap/extension-link` — link support
- `@tiptap/extension-placeholder` — placeholder text
- `@tailwindcss/typography` — prose styling for public pages
