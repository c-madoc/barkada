# Content Version History Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add version history to the content page editor so admins can view, name, restore, and delete previous versions.

**Architecture:** New `content_page_versions` table stores snapshots on every save. The existing `content_pages` table remains the single source of truth for public-facing reads. A new `VersionHistory` client component renders the version list with rename/restore/delete/preview actions. Server actions handle all mutations.

**Tech Stack:** Supabase (Postgres migration + RLS), Next.js server actions, React client components (ShadCN UI), TipTap (read-only preview)

---

### Task 1: Database Migration

**Files:**
- Create: `supabase/migrations/<timestamp>_create_content_page_versions.sql`

**Step 1: Create the migration**

Apply this migration via Supabase MCP `apply_migration`:

```sql
-- Create content_page_versions table
CREATE TABLE public.content_page_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL REFERENCES public.content_pages(slug) ON DELETE CASCADE,
  version_number integer NOT NULL,
  name text NOT NULL,
  content text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  UNIQUE (slug, version_number)
);

-- Enable RLS
ALTER TABLE public.content_page_versions ENABLE ROW LEVEL SECURITY;

-- Only admins can read versions
CREATE POLICY "Admins can read content_page_versions"
  ON public.content_page_versions FOR SELECT
  USING (public.is_admin());

-- Only admins can insert versions
CREATE POLICY "Admins can insert content_page_versions"
  ON public.content_page_versions FOR INSERT
  WITH CHECK (public.is_admin());

-- Only admins can update versions (rename)
CREATE POLICY "Admins can update content_page_versions"
  ON public.content_page_versions FOR UPDATE
  USING (public.is_admin());

-- Only admins can delete versions
CREATE POLICY "Admins can delete content_page_versions"
  ON public.content_page_versions FOR DELETE
  USING (public.is_admin());

-- Seed v1 for any content pages that already have non-empty content
INSERT INTO public.content_page_versions (slug, version_number, name, content, created_by)
SELECT slug, 1, 'v1', content, updated_by
FROM public.content_pages
WHERE content != '';
```

**Step 2: Verify migration**

Run SQL query to confirm the table exists and seed data is correct:
```sql
SELECT * FROM public.content_page_versions ORDER BY slug, version_number;
```

---

### Task 2: Version Queries

**Files:**
- Modify: `src/features/content/queries.ts`

**Step 1: Add ContentPageVersion interface and query function**

Add to the end of `src/features/content/queries.ts`:

```typescript
export interface ContentPageVersion {
  id: string;
  slug: string;
  version_number: number;
  name: string;
  content: string;
  created_at: string;
  created_by: string | null;
  editor_name: string | null;
}

export async function getContentPageVersions(
  slug: string
): Promise<ContentPageVersion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_page_versions")
    .select("*, profiles:created_by(first_name, last_name)")
    .eq("slug", slug)
    .order("version_number", { ascending: false });

  if (error) return [];
  return (data ?? []).map((row) => {
    const profile = row.profiles as {
      first_name: string | null;
      last_name: string | null;
    } | null;
    const editorName = profile
      ? [profile.first_name, profile.last_name].filter(Boolean).join(" ") ||
        null
      : null;
    return {
      id: row.id,
      slug: row.slug,
      version_number: row.version_number,
      name: row.name,
      content: row.content,
      created_at: row.created_at,
      created_by: row.created_by,
      editor_name: editorName,
    };
  });
}
```

---

### Task 3: Server Actions

**Files:**
- Modify: `src/features/content/actions.ts`

**Step 1: Update `updateContentPage` to also create a version**

Replace the entire `updateContentPage` function body to also insert a version after updating:

```typescript
"use server";

import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/roles";
import { revalidatePath } from "next/cache";
import { CONTENT_SLUGS } from "./content-pages";

export async function updateContentPage(
  slug: string,
  content: string
): Promise<{ error: string | null }> {
  await requireAdmin();

  if (!CONTENT_SLUGS.includes(slug)) {
    return { error: "Invalid content page" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const { error } = await supabase
    .from("content_pages")
    .update({
      content,
      updated_by: user.id,
    })
    .eq("slug", slug);

  if (error) {
    return { error: "Failed to update content" };
  }

  // Create version snapshot
  const { data: maxVersion } = await supabase
    .from("content_page_versions")
    .select("version_number")
    .eq("slug", slug)
    .order("version_number", { ascending: false })
    .limit(1)
    .single();

  const nextVersion = (maxVersion?.version_number ?? 0) + 1;

  await supabase.from("content_page_versions").insert({
    slug,
    version_number: nextVersion,
    name: `v${nextVersion}`,
    content,
    created_by: user.id,
  });

  revalidatePath(`/${slug}`);
  revalidatePath("/admin/settings/content");
  return { error: null };
}
```

**Step 2: Add `restoreContentVersion` action**

Append to `src/features/content/actions.ts`:

```typescript
export async function restoreContentVersion(
  versionId: string
): Promise<{ error: string | null }> {
  await requireAdmin();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  // Fetch the version to restore
  const { data: version, error: fetchError } = await supabase
    .from("content_page_versions")
    .select("slug, version_number, content")
    .eq("id", versionId)
    .single();

  if (fetchError || !version) {
    return { error: "Version not found" };
  }

  // Update the live content page
  const { error: updateError } = await supabase
    .from("content_pages")
    .update({
      content: version.content,
      updated_by: user.id,
    })
    .eq("slug", version.slug);

  if (updateError) {
    return { error: "Failed to restore content" };
  }

  // Create a new version entry for the restore
  const { data: maxVersion } = await supabase
    .from("content_page_versions")
    .select("version_number")
    .eq("slug", version.slug)
    .order("version_number", { ascending: false })
    .limit(1)
    .single();

  const nextVersion = (maxVersion?.version_number ?? 0) + 1;

  await supabase.from("content_page_versions").insert({
    slug: version.slug,
    version_number: nextVersion,
    name: `Restored from v${version.version_number}`,
    content: version.content,
    created_by: user.id,
  });

  revalidatePath(`/${version.slug}`);
  revalidatePath("/admin/settings/content");
  return { error: null };
}
```

**Step 3: Add `renameContentVersion` action**

Append to `src/features/content/actions.ts`:

```typescript
export async function renameContentVersion(
  versionId: string,
  name: string
): Promise<{ error: string | null }> {
  await requireAdmin();

  const trimmed = name.trim();
  if (!trimmed) {
    return { error: "Version name cannot be empty" };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("content_page_versions")
    .update({ name: trimmed })
    .eq("id", versionId);

  if (error) {
    return { error: "Failed to rename version" };
  }

  revalidatePath("/admin/settings/content");
  return { error: null };
}
```

**Step 4: Add `deleteContentVersion` action**

Append to `src/features/content/actions.ts`:

```typescript
export async function deleteContentVersion(
  versionId: string
): Promise<{ error: string | null }> {
  await requireAdmin();

  const supabase = await createClient();
  const { data: version } = await supabase
    .from("content_page_versions")
    .select("slug")
    .eq("id", versionId)
    .single();

  const { error } = await supabase
    .from("content_page_versions")
    .delete()
    .eq("id", versionId);

  if (error) {
    return { error: "Failed to delete version" };
  }

  if (version) {
    revalidatePath("/admin/settings/content");
  }
  return { error: null };
}
```

---

### Task 4: Version History Component

**Files:**
- Create: `src/features/content/components/version-history.tsx`

Build a `VersionHistory` client component that:

**Props:**
```typescript
interface VersionHistoryProps {
  versions: ContentPageVersion[];
  onRestore: () => void; // callback to refresh after restore
}
```

**Features:**
- Collapsible section using ShadCN `Collapsible` with a "Version history" header and count badge
- List of versions, newest first, each showing: name (editable inline via Input), date, author, action buttons
- **Rename:** Click the version name to switch to an Input field. On blur or Enter, calls `renameContentVersion`. On Escape, cancels.
- **Preview:** Opens a Dialog with the version's HTML content rendered read-only using `prose` styling (sanitized with DOMPurify)
- **Restore:** AlertDialog confirmation → calls `restoreContentVersion` → shows toast → calls `onRestore()`
- **Delete:** AlertDialog confirmation → calls `deleteContentVersion` → shows toast → calls `onRestore()`
- Each version row uses a DropdownMenu (three-dot menu) with Preview, Restore, Delete actions
- The version name is inline-editable (click to edit) separate from the dropdown

**UI layout for each version row:**
```
[editable name]          [date] [by Author]  [⋮ menu]
```

Keep this component under 300 lines. Import `ContentPageVersion` from queries, actions from actions.

---

### Task 5: Integrate Version History into Content Editor

**Files:**
- Modify: `src/features/content/components/content-editor.tsx`
- Modify: `src/app/(dashboard)/admin/settings/content/page.tsx`

**Step 1: Update the content page to fetch versions**

In `src/app/(dashboard)/admin/settings/content/page.tsx`, also call `getContentPageVersions` for the initially selected page, or fetch all versions grouped by slug. Since pages are few (4), fetch versions for all slugs:

Add a new query `getAllContentPageVersions()` to `queries.ts` that fetches all versions (no slug filter), or pass versions per-page. Simpler approach: pass all versions and let the client filter by selected slug.

Add to `queries.ts`:
```typescript
export async function getAllContentPageVersions(): Promise<ContentPageVersion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_page_versions")
    .select("*, profiles:created_by(first_name, last_name)")
    .order("version_number", { ascending: false });

  if (error) return [];
  return (data ?? []).map((row) => {
    const profile = row.profiles as {
      first_name: string | null;
      last_name: string | null;
    } | null;
    const editorName = profile
      ? [profile.first_name, profile.last_name].filter(Boolean).join(" ") || null
      : null;
    return {
      id: row.id,
      slug: row.slug,
      version_number: row.version_number,
      name: row.name,
      content: row.content,
      created_at: row.created_at,
      created_by: row.created_by,
      editor_name: editorName,
    };
  });
}
```

**Step 2: Update the page component**

In `src/app/(dashboard)/admin/settings/content/page.tsx`, fetch versions alongside pages:
```typescript
const [pages, versions] = await Promise.all([
  getContentPages(),
  getAllContentPageVersions(),
]);
```
Pass `versions` to `ContentEditor`.

**Step 3: Update ContentEditor props and render VersionHistory**

- Add `versions: ContentPageVersion[]` to `ContentEditorProps`
- Filter versions by `selectedSlug` and pass to `<VersionHistory>`
- Render `<VersionHistory>` below the Card (after the save button area), outside the Card
- On `onRestore` callback, call `router.refresh()`

---

### Task 6: Commit

**Step 1: Commit all changes**

```bash
git add supabase/migrations/ src/features/content/ src/app/(dashboard)/admin/settings/content/
git commit -m "feat(content): add version history with rename, restore, and delete"
```
