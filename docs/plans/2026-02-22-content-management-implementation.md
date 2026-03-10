# Content Management Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add admin-managed content pages (Privacy Policy, Terms of Service, Cookie Policy, Acceptable Use Policy) with a TipTap rich text editor and public-facing routes that render the saved content.

**Architecture:** Dedicated `content_pages` table with fixed slugs. Admin route at `/admin/settings/content` with a dropdown selector and TipTap WYSIWYG editor. Public dynamic route at `(marketing)/[slug]/page.tsx` renders HTML with Tailwind Typography `prose` classes. Feature code lives in `src/features/content/`.

**Tech Stack:** Next.js 16 (App Router), Supabase (Postgres + RLS), TipTap (rich text editor), @tailwindcss/typography (prose rendering), ShadCN UI components

---

### Task 1: Install Dependencies

**Files:**
- Modify: `package.json`

**Step 1: Install TipTap packages and Tailwind Typography**

Run:
```bash
npm install @tiptap/react @tiptap/starter-kit @tiptap/pm @tiptap/extension-link @tiptap/extension-placeholder @tailwindcss/typography
```

**Step 2: Add Typography plugin to globals.css**

Modify: `src/app/globals.css` — add the typography import after the existing imports:

```css
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@import "@tailwindcss/typography";
```

**Step 3: Verify dev server starts**

Run: `npm run dev` — confirm no build errors.

**Step 4: Commit**

```bash
git add package.json package-lock.json src/app/globals.css
git commit -m "chore: install TipTap and Tailwind Typography dependencies"
```

---

### Task 2: Create Database Migration

**Files:**
- Create: `supabase/migrations/<timestamp>_create_content_pages.sql` (use Supabase MCP `apply_migration`)

**Step 1: Apply migration via Supabase MCP**

Use `mcp__supabase__apply_migration` with name `create_content_pages` and this SQL:

```sql
-- Create content_pages table
CREATE TABLE public.content_pages (
  slug text PRIMARY KEY,
  title text NOT NULL,
  content text NOT NULL DEFAULT '',
  updated_at timestamptz DEFAULT now() NOT NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

-- Enable RLS
ALTER TABLE public.content_pages ENABLE ROW LEVEL SECURITY;

-- Anyone can read content pages (public-facing)
CREATE POLICY "Anyone can read content_pages"
  ON public.content_pages FOR SELECT
  USING (true);

-- Only admins can insert content pages
CREATE POLICY "Admins can insert content_pages"
  ON public.content_pages FOR INSERT
  WITH CHECK (public.is_admin());

-- Only admins can update content pages
CREATE POLICY "Admins can update content_pages"
  ON public.content_pages FOR UPDATE
  USING (public.is_admin());

-- Only admins can delete content pages
CREATE POLICY "Admins can delete content_pages"
  ON public.content_pages FOR DELETE
  USING (public.is_admin());

-- Auto-update updated_at on change
CREATE TRIGGER set_content_pages_updated_at
  BEFORE UPDATE ON public.content_pages
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Seed fixed content page slugs with empty content
INSERT INTO public.content_pages (slug, title) VALUES
  ('privacy-policy', 'Privacy Policy'),
  ('terms-of-service', 'Terms of Service'),
  ('cookie-policy', 'Cookie Policy'),
  ('acceptable-use', 'Acceptable Use Policy');
```

**Step 2: Verify migration applied**

Use `mcp__supabase__list_tables` to confirm `content_pages` exists in `public` schema.

Use `mcp__supabase__execute_sql` to verify seed data:
```sql
SELECT slug, title, content FROM public.content_pages ORDER BY slug;
```
Expected: 4 rows with empty content.

**Step 3: Pull migration file to local**

Run:
```bash
npx supabase db pull --local
```

If that doesn't create the file, the MCP tool should have already created it at `supabase/migrations/<timestamp>_create_content_pages.sql`. Verify it exists.

**Step 4: Commit**

```bash
git add supabase/migrations/
git commit -m "feat: add content_pages table with RLS and seed data"
```

---

### Task 3: Create Content Feature — Slug Definitions and Queries

**Files:**
- Create: `src/features/content/content-pages.ts`
- Create: `src/features/content/queries.ts`

**Step 1: Create slug definitions**

Create `src/features/content/content-pages.ts`:

```typescript
export interface ContentPageDef {
  slug: string;
  title: string;
}

export const CONTENT_PAGES: ContentPageDef[] = [
  { slug: "privacy-policy", title: "Privacy Policy" },
  { slug: "terms-of-service", title: "Terms of Service" },
  { slug: "cookie-policy", title: "Cookie Policy" },
  { slug: "acceptable-use", title: "Acceptable Use Policy" },
];

export const CONTENT_SLUGS = CONTENT_PAGES.map((p) => p.slug);
```

**Step 2: Create query functions**

Create `src/features/content/queries.ts`:

```typescript
import { createClient } from "@/lib/supabase/server";

export interface ContentPage {
  slug: string;
  title: string;
  content: string;
  updated_at: string;
  updated_by: string | null;
}

export async function getContentPage(slug: string): Promise<ContentPage | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_pages")
    .select("*")
    .eq("slug", slug)
    .single();

  if (error || !data) return null;
  return data as ContentPage;
}

export async function getContentPages(): Promise<ContentPage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_pages")
    .select("*")
    .order("slug");

  if (error) return [];
  return (data ?? []) as ContentPage[];
}
```

**Step 3: Commit**

```bash
git add src/features/content/
git commit -m "feat: add content page slug definitions and query functions"
```

---

### Task 4: Create Content Feature — Server Action

**Files:**
- Create: `src/features/content/actions.ts`

**Step 1: Create updateContentPage server action**

Create `src/features/content/actions.ts`:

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

  revalidatePath(`/${slug}`);
  revalidatePath("/admin/settings/content");
  return { error: null };
}
```

**Step 2: Commit**

```bash
git add src/features/content/actions.ts
git commit -m "feat: add updateContentPage server action"
```

---

### Task 5: Create TipTap Content Editor Component

**Files:**
- Create: `src/features/content/components/content-editor.tsx`

**Step 1: Create the editor component**

Create `src/features/content/components/content-editor.tsx`:

```tsx
"use client";

import { useState, useCallback } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { updateContentPage } from "@/features/content/actions";
import { toast } from "sonner";
import type { ContentPage } from "@/features/content/queries";
import {
  Bold,
  Italic,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Link as LinkIcon,
  Undo,
  Redo,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ContentEditorProps {
  pages: ContentPage[];
}

function EditorToolbar({ editor }: { editor: ReturnType<typeof useEditor> }) {
  if (!editor) return null;

  const tools = [
    {
      icon: Bold,
      action: () => editor.chain().focus().toggleBold().run(),
      active: editor.isActive("bold"),
      label: "Bold",
    },
    {
      icon: Italic,
      action: () => editor.chain().focus().toggleItalic().run(),
      active: editor.isActive("italic"),
      label: "Italic",
    },
    {
      icon: Heading2,
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      active: editor.isActive("heading", { level: 2 }),
      label: "Heading 2",
    },
    {
      icon: Heading3,
      action: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
      active: editor.isActive("heading", { level: 3 }),
      label: "Heading 3",
    },
    {
      icon: List,
      action: () => editor.chain().focus().toggleBulletList().run(),
      active: editor.isActive("bulletList"),
      label: "Bullet list",
    },
    {
      icon: ListOrdered,
      action: () => editor.chain().focus().toggleOrderedList().run(),
      active: editor.isActive("orderedList"),
      label: "Ordered list",
    },
    {
      icon: Quote,
      action: () => editor.chain().focus().toggleBlockquote().run(),
      active: editor.isActive("blockquote"),
      label: "Blockquote",
    },
    {
      icon: LinkIcon,
      action: () => {
        const url = window.prompt("URL:");
        if (url) {
          editor.chain().focus().setLink({ href: url }).run();
        }
      },
      active: editor.isActive("link"),
      label: "Link",
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-1 border-b p-2">
      {tools.map((tool) => (
        <Button
          key={tool.label}
          type="button"
          variant="ghost"
          size="icon"
          className={cn("size-8", tool.active && "bg-accent")}
          onClick={tool.action}
          title={tool.label}
        >
          <tool.icon className="size-4" />
        </Button>
      ))}
      <div className="ml-auto flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          title="Undo"
        >
          <Undo className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          title="Redo"
        >
          <Redo className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export function ContentEditor({ pages }: ContentEditorProps) {
  const [selectedSlug, setSelectedSlug] = useState(pages[0]?.slug ?? "");
  const [saving, setSaving] = useState(false);

  const selectedPage = pages.find((p) => p.slug === selectedSlug);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false }),
      Placeholder.configure({ placeholder: "Start writing content..." }),
    ],
    content: selectedPage?.content ?? "",
    editorProps: {
      attributes: {
        class: "prose prose-sm dark:prose-invert max-w-none p-4 min-h-[400px] focus:outline-none",
      },
    },
  });

  const handlePageChange = useCallback(
    (slug: string) => {
      setSelectedSlug(slug);
      const page = pages.find((p) => p.slug === slug);
      editor?.commands.setContent(page?.content ?? "");
    },
    [editor, pages]
  );

  async function handleSave() {
    if (!editor || !selectedSlug) return;
    setSaving(true);

    const html = editor.getHTML();
    // TipTap returns "<p></p>" for empty content — normalize to empty string
    const content = html === "<p></p>" ? "" : html;
    const result = await updateContentPage(selectedSlug, content);

    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Content saved");
    }
    setSaving(false);
  }

  const updatedAt = selectedPage?.updated_at
    ? new Date(selectedPage.updated_at).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="hidden md:block">Content</CardTitle>
        <CardDescription>
          Edit public content pages. Changes are published immediately on save.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <Select value={selectedSlug} onValueChange={handlePageChange}>
            <SelectTrigger className="w-full sm:w-64">
              <SelectValue placeholder="Select a page" />
            </SelectTrigger>
            <SelectContent>
              {pages.map((page) => (
                <SelectItem key={page.slug} value={page.slug}>
                  {page.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="rounded-md border">
            <EditorToolbar editor={editor} />
            <EditorContent editor={editor} />
          </div>

          <div className="flex items-center justify-between">
            <div>
              {updatedAt && (
                <p className="text-sm text-muted-foreground">
                  Last updated {updatedAt}
                </p>
              )}
            </div>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Commit**

```bash
git add src/features/content/components/
git commit -m "feat: add TipTap content editor component"
```

---

### Task 6: Create Admin Content Settings Page and Update Navigation

**Files:**
- Create: `src/app/(dashboard)/admin/settings/content/page.tsx`
- Modify: `src/features/admin/components/admin-settings-nav.tsx` — add "Content" nav item

**Step 1: Create the admin content page**

Create `src/app/(dashboard)/admin/settings/content/page.tsx`:

```tsx
import { getContentPages } from "@/features/content/queries";
import { ContentEditor } from "@/features/content/components/content-editor";

export default async function AdminContentPage() {
  const pages = await getContentPages();

  return <ContentEditor pages={pages} />;
}
```

**Step 2: Add "Content" to admin settings nav**

Modify `src/features/admin/components/admin-settings-nav.tsx`:

Add `FileText` to the lucide-react imports:
```typescript
import { Settings, Paintbrush, ToggleLeft, FileText } from "lucide-react";
```

Add the Content nav item to the `navItems` array (after Features):
```typescript
const navItems = [
  { title: "General", href: "/admin/settings", icon: Settings },
  { title: "Branding", href: "/admin/settings/branding", icon: Paintbrush },
  { title: "Features", href: "/admin/settings/features", icon: ToggleLeft },
  { title: "Content", href: "/admin/settings/content", icon: FileText },
];
```

**Step 3: Verify the admin page renders**

Run: `npm run dev` — navigate to `/admin/settings/content` (logged in as admin). Confirm:
- Dropdown shows all 4 content pages
- TipTap editor renders with toolbar
- Switching pages swaps editor content
- Saving shows success toast

**Step 4: Commit**

```bash
git add src/app/(dashboard)/admin/settings/content/ src/features/admin/components/admin-settings-nav.tsx
git commit -m "feat: add admin content settings page with editor and navigation"
```

---

### Task 7: Create Public Content Pages Route

**Files:**
- Create: `src/app/(marketing)/[slug]/page.tsx`

**Step 1: Create the dynamic public page**

Create `src/app/(marketing)/[slug]/page.tsx`:

```tsx
import { notFound } from "next/navigation";
import { CONTENT_PAGES } from "@/features/content/content-pages";
import { getContentPage } from "@/features/content/queries";
import Link from "next/link";
import { Button } from "@/components/ui/button";

interface ContentPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return CONTENT_PAGES.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }: ContentPageProps) {
  const { slug } = await params;
  const pageDef = CONTENT_PAGES.find((p) => p.slug === slug);
  if (!pageDef) return {};
  return { title: pageDef.title };
}

export default async function ContentPageRoute({ params }: ContentPageProps) {
  const { slug } = await params;

  // Only allow known content page slugs
  if (!CONTENT_PAGES.some((p) => p.slug === slug)) {
    notFound();
  }

  const page = await getContentPage(slug);
  const pageDef = CONTENT_PAGES.find((p) => p.slug === slug)!;

  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="border-b">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <Link href="/">
            <span className="text-xl font-bold">App Template</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-4">
            <Link href="/login">
              <Button variant="ghost">Sign in</Button>
            </Link>
            <Link href="/signup">
              <Button>Get started</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1">
        <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-bold tracking-tight mb-8">
            {pageDef.title}
          </h1>
          {page?.content ? (
            <div
              className="prose prose-neutral dark:prose-invert max-w-none"
              dangerouslySetInnerHTML={{ __html: page.content }}
            />
          ) : (
            <p className="text-muted-foreground">
              This page is coming soon.
            </p>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t py-8">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          &copy; {new Date().getFullYear()} App Template. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
```

**Step 2: Verify public pages render**

Run: `npm run dev` — navigate to:
- `/privacy-policy` — should show "Privacy Policy" heading + "coming soon" (no content yet)
- `/terms-of-service` — should show "Terms of Service" heading + "coming soon"
- `/cookie-policy` — should show "Cookie Policy" heading + "coming soon"
- `/acceptable-use` — should show "Acceptable Use Policy" heading + "coming soon"
- `/random-slug` — should 404

**Step 3: Verify end-to-end flow**

1. Go to `/admin/settings/content`, pick "Privacy Policy", type some content, save
2. Go to `/privacy-policy` — content should appear rendered with prose styling

**Step 4: Commit**

```bash
git add src/app/(marketing)/[slug]/
git commit -m "feat: add public content pages with dynamic slug routing"
```

---

### Task 8: Run Supabase Advisors

**Step 1: Check security advisors**

Use `mcp__supabase__get_advisors` with type `security` to verify no issues with the new table (RLS enabled, policies correct).

**Step 2: Check performance advisors**

Use `mcp__supabase__get_advisors` with type `performance` to verify no performance issues.

**Step 3: Fix any issues found**

If advisors flag missing indexes or RLS issues, fix them with additional migrations.

**Step 4: Commit any fixes**

```bash
git add supabase/migrations/
git commit -m "fix: address Supabase advisor recommendations"
```
(Skip if no issues found.)
