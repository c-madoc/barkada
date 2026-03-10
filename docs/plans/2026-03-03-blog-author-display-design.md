# Blog Author Display Mode — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a three-mode author display setting (profile/custom/hidden) to blog posts, controlled per-post from the admin panel.

**Architecture:** New `author_display` and `author_display_name` columns on `blog_posts`. Admin panel gets a radio group beside category. Public display components conditionally render author info based on the mode. Mobile fetches the new columns alongside existing data.

**Tech Stack:** Supabase migration (Postgres), Next.js server actions, React (ShadCN RadioGroup + Input), React Native (NativeWind), `@procraft/shared` types.

---

## Task 1: Database Migration

**Files:**
- Create: `supabase/migrations/<timestamp>_add_blog_author_display.sql`

**Step 1: Write and apply the migration**

```sql
-- Add author display mode to blog_posts
ALTER TABLE blog_posts
  ADD COLUMN author_display text NOT NULL DEFAULT 'profile'
    CHECK (author_display IN ('profile', 'custom', 'hidden')),
  ADD COLUMN author_display_name text;
```

Use the Supabase MCP `apply_migration` tool with name `add_blog_author_display`.

**Step 2: Verify**

Run SQL: `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_name = 'blog_posts' AND column_name IN ('author_display', 'author_display_name');`

Expected: two rows — `author_display` (text, NO, 'profile') and `author_display_name` (text, YES, null).

**Step 3: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(blog): add author_display and author_display_name columns"
```

---

## Task 2: Shared Types

**Files:**
- Modify: `packages/shared/src/types/index.ts:157-176`

**Step 1: Add the new type and fields**

After line 159 (`export type BlogStatus = ...`), add:

```ts
export type BlogAuthorDisplay = "profile" | "custom" | "hidden";
```

Add two new fields to the `BlogPost` interface, after `author_id` (line 172):

```ts
  author_display: BlogAuthorDisplay;
  author_display_name: string | null;
```

**Step 2: Export from barrel**

Check `packages/shared/src/index.ts` — ensure `BlogAuthorDisplay` is exported. If the barrel re-exports all from `./types`, it's automatic.

**Step 3: Commit**

```bash
git add packages/shared/
git commit -m "feat(blog): add BlogAuthorDisplay type and fields to BlogPost"
```

---

## Task 3: Server Queries

**Files:**
- Modify: `apps/web/src/features/blog/queries.ts:4-44`

**Step 1: Update `BlogPostWithAuthor` interface**

Add after `author_id` (line 15):

```ts
  author_display: BlogAuthorDisplay;
  author_display_name: string | null;
```

Update the import on line 2 to include `BlogAuthorDisplay`:

```ts
import type { BlogCategory, BlogStatus, BlogAuthorDisplay } from "@procraft/shared";
```

**Step 2: Update `mapRow()` function**

Add after the `author_id` mapping (line 35):

```ts
    author_display: row.author_display ?? "profile",
    author_display_name: row.author_display_name ?? null,
```

**Step 3: Commit**

```bash
git add apps/web/src/features/blog/queries.ts
git commit -m "feat(blog): include author_display fields in queries"
```

---

## Task 4: Server Actions

**Files:**
- Modify: `apps/web/src/features/blog/admin-actions.ts:22-31, 44-53, 81-90`

**Step 1: Update `createBlogPost` input type**

Add to the input type (after line 30, `meta_description`):

```ts
  author_display?: string;
  author_display_name?: string | null;
```

**Step 2: Update `createBlogPost` insert object**

Add to the insert call (after `meta_description` on line 52):

```ts
      author_display: input.author_display ?? "profile",
      author_display_name: input.author_display === "custom" ? (input.author_display_name ?? null) : null,
```

**Step 3: Update `updateBlogPost` input type**

Add to the input type (after line 89, `meta_description`):

```ts
    author_display?: string;
    author_display_name?: string | null;
```

**Step 4: Update `updateBlogPost` body**

The current code passes `input` directly to `.update(input)` (line 97). This will work automatically since the new fields are optional and Supabase will ignore undefined values.

However, we need to sanitize: if `author_display` is not `'custom'`, clear `author_display_name`. Replace the `.update(input)` call with:

```ts
  const updateData = { ...input };
  if (updateData.author_display && updateData.author_display !== "custom") {
    updateData.author_display_name = null;
  }

  const { error } = await supabase
    .from("blog_posts")
    .update(updateData)
    .eq("id", id);
```

**Step 5: Commit**

```bash
git add apps/web/src/features/blog/admin-actions.ts
git commit -m "feat(blog): accept author_display in create/update actions"
```

---

## Task 5: Admin Panel UI

**Files:**
- Modify: `apps/web/src/features/blog/components/blog-post-panel.tsx`

**Step 1: Add imports**

Add to the existing imports:

```ts
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { BlogAuthorDisplay } from "@procraft/shared";
```

Update the `BlogCategory` import line to also import `BlogAuthorDisplay` if not already from shared.

**Step 2: Add state variables**

After the `category` state (line 71), add:

```ts
  const [authorDisplay, setAuthorDisplay] = useState<BlogAuthorDisplay>(
    (post?.author_display as BlogAuthorDisplay) ?? "profile"
  );
  const [authorDisplayName, setAuthorDisplayName] = useState(
    post?.author_display_name ?? ""
  );
```

**Step 3: Update the reset effect**

In the `useEffect` that resets form state (lines 92-101), add:

```ts
    setAuthorDisplay((post?.author_display as BlogAuthorDisplay) ?? "profile");
    setAuthorDisplayName(post?.author_display_name ?? "");
```

**Step 4: Update `getFormInput()`**

In `getFormInput()` (lines 142-153), add to the return object:

```ts
      author_display: authorDisplay,
      author_display_name: authorDisplay === "custom" ? authorDisplayName : null,
```

**Step 5: Add the "Post as" radio group UI**

Insert after the category `</div>` (after line 300), before the cover image section:

```tsx
          {/* Post as */}
          <div className="space-y-2">
            <Label>Post as</Label>
            <RadioGroup
              value={authorDisplay}
              onValueChange={(v) => {
                const mode = v as BlogAuthorDisplay;
                setAuthorDisplay(mode);
                if (mode === "custom" && !authorDisplayName) {
                  setAuthorDisplayName(post?.author_name ?? "");
                }
              }}
              className="space-y-2"
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="profile" id="author-profile" />
                <Label htmlFor="author-profile" className="font-normal cursor-pointer">
                  Profile{post?.author_name ? ` (${post.author_name})` : ""}
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="custom" id="author-custom" />
                <Label htmlFor="author-custom" className="font-normal cursor-pointer">
                  Custom name
                </Label>
              </div>
              {authorDisplay === "custom" && (
                <Input
                  value={authorDisplayName}
                  onChange={(e) => setAuthorDisplayName(e.target.value)}
                  placeholder="Enter display name"
                  className="ml-6"
                />
              )}
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="hidden" id="author-hidden" />
                <Label htmlFor="author-hidden" className="font-normal cursor-pointer">
                  Hidden
                </Label>
              </div>
            </RadioGroup>
          </div>
```

**Step 6: Add validation**

In `handleCreate` (line 155), after the slug check, add:

```ts
    if (authorDisplay === "custom" && !authorDisplayName.trim()) {
      toast.error("Display name is required for custom author");
      return;
    }
```

**Step 7: Commit**

```bash
git add apps/web/src/features/blog/
git commit -m "feat(blog): add Post as radio group to admin panel"
```

---

## Task 6: Web Public Display — Blog Post Card

**Files:**
- Modify: `apps/web/src/features/blog/components/blog-post-card.tsx:24-85`

**Step 1: Update author display logic**

Replace the author + date section (lines 70-85) with conditional rendering:

```tsx
        {/* Author + date */}
        <div className="flex items-center gap-2 pt-2">
          {post.author_display === "profile" && (
            <>
              <Avatar className="h-6 w-6">
                {post.author_avatar_url && (
                  <AvatarImage src={post.author_avatar_url} alt={post.author_name} />
                )}
                <AvatarFallback className="text-[10px]">{initials}</AvatarFallback>
              </Avatar>
              <span className="text-sm text-muted-foreground">
                {post.author_name}
              </span>
              <span className="text-sm text-muted-foreground">·</span>
            </>
          )}
          {post.author_display === "custom" && post.author_display_name && (
            <>
              <span className="text-sm text-muted-foreground">
                {post.author_display_name}
              </span>
              <span className="text-sm text-muted-foreground">·</span>
            </>
          )}
          <span className="text-sm text-muted-foreground">
            {formatDate(post.published_at ?? post.created_at)}
          </span>
        </div>
```

Also guard the `initials` computation (lines 25-30) so it doesn't break when not used — wrap it:

```ts
  const initials = post.author_display === "profile"
    ? post.author_name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "";
```

**Step 2: Commit**

```bash
git add apps/web/src/features/blog/components/blog-post-card.tsx
git commit -m "feat(blog): conditional author display in blog post card"
```

---

## Task 7: Web Public Display — Blog Post Content (Detail)

**Files:**
- Modify: `apps/web/src/features/blog/components/blog-post-content.tsx:32-60, 105-117`

**Step 1: Update initials computation**

Replace lines 33-38:

```ts
  const initials = post.author_display === "profile"
    ? post.author_name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "";
```

**Step 2: Update JSON-LD structured data**

Replace the `author` field in `jsonLd` (lines 49-52) with conditional logic:

```ts
    ...(post.author_display !== "hidden" && {
      author: {
        "@type": "Person",
        name: post.author_display === "custom"
          ? post.author_display_name
          : post.author_name,
      },
    }),
```

**Step 3: Update author section in JSX**

Replace lines 105-117 (the Author section) with:

```tsx
          {/* Author */}
          {post.author_display === "profile" && (
            <div className="mt-6 flex items-center gap-3">
              <Avatar className="h-10 w-10">
                {post.author_avatar_url && (
                  <AvatarImage
                    src={post.author_avatar_url}
                    alt={post.author_name}
                  />
                )}
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <span className="font-medium">{post.author_name}</span>
            </div>
          )}
          {post.author_display === "custom" && post.author_display_name && (
            <p className="mt-6 font-medium">{post.author_display_name}</p>
          )}
```

When `author_display === "hidden"`, nothing renders — the title goes straight to body.

**Step 4: Commit**

```bash
git add apps/web/src/features/blog/components/blog-post-content.tsx
git commit -m "feat(blog): conditional author display in blog post detail"
```

---

## Task 8: Mobile Blog List

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/blog.tsx:13-23, 79, 164, 193-199`

**Step 1: Update `BlogPostItem` type**

Add to the type (after line 21):

```ts
  author_display: string;
  author_display_name: string | null;
```

**Step 2: Update query select**

Update the `.select()` on line 79 to include the new columns:

```ts
      .select("id, title, slug, body, excerpt, cover_image_url, category, published_at, author_display, author_display_name, profiles:author_id(first_name, last_name)")
```

**Step 3: Update author display in render**

Replace lines 195-199 (the author/date Text) with:

```tsx
                    <Text className="text-sm text-muted-foreground">
                      {item.published_at ? formatDate(item.published_at) : ""}
                      {item.author_display !== "hidden" && (
                        <>
                          {item.published_at ? " · " : ""}
                          {item.author_display === "custom"
                            ? item.author_display_name
                            : authorName}
                        </>
                      )}
                    </Text>
```

**Step 4: Commit**

```bash
git add apps/mobile/app/\(app\)/\(tabs\)/you/blog.tsx
git commit -m "feat(blog): conditional author display in mobile blog list"
```

---

## Task 9: Mobile Blog Detail

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/blog-detail.tsx:12-22, 68, 107, 141-142`

**Step 1: Update `BlogPostDetail` type**

Add to the type (after line 21):

```ts
  author_display: string;
  author_display_name: string | null;
```

**Step 2: Update query select**

Update the `.select()` on line 68 to include the new columns:

```ts
      .select("id, title, slug, body, excerpt, cover_image_url, category, published_at, author_display, author_display_name, profiles:author_id(first_name, last_name)")
```

**Step 3: Update author display in JSX**

Replace line 142 with:

```tsx
        {post.author_display === "profile" && (
          <Text className="text-sm text-muted-foreground">{authorName}</Text>
        )}
        {post.author_display === "custom" && post.author_display_name && (
          <Text className="text-sm text-muted-foreground">{post.author_display_name}</Text>
        )}
```

When `hidden`, neither block renders.

**Step 4: Commit**

```bash
git add apps/mobile/app/\(app\)/\(tabs\)/you/blog-detail.tsx
git commit -m "feat(blog): conditional author display in mobile blog detail"
```

---

## Task 10: Update Documentation

**Files:**
- Modify: `apps/web/src/features/blog/CLAUDE.md`
- Modify: `CLAUDE.md` (root)

**Step 1: Update blog feature CLAUDE.md**

Add to the Database section:

```
- `author_display` column: 'profile' (show name+avatar), 'custom' (show custom name only), or 'hidden' (no author shown)
- `author_display_name` column: custom display name when author_display='custom'
```

**Step 2: Update root CLAUDE.md blog section**

Add a line to the Blog section describing the feature:

```
- **Author display:** Per-post setting (profile/custom/hidden). Profile shows admin's name+avatar, custom shows a text-only name, hidden removes author entirely from public views. Admin panel radio group beside category.
```

**Step 3: Commit**

```bash
git add CLAUDE.md apps/web/src/features/blog/CLAUDE.md
git commit -m "docs: document blog author display mode feature"
```
