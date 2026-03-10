# Changelog List UI Redesign Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Redesign the user-facing changelog list with category filters, search, a hero entry, improved badges, and load-more pagination.

**Architecture:** Single-file rewrite of `changelog-list.tsx`. All new logic (filtering, search, pagination) is client-side state in the existing component. No new server actions, API routes, or database changes. The server component page continues to fetch all published entries and pass them as props.

**Tech Stack:** React state + useMemo for filtering/pagination, ShadCN Button for filter pills, ShadCN Input for search, Lucide icons, DOMPurify (already used), Tailwind color utilities for category dots.

**Design doc:** `docs/plans/2026-02-28-changelog-list-redesign-design.md`

---

### Task 1: Extract category constants and add dot color mapping

**Files:**
- Modify: `apps/web/src/features/changelog/components/changelog-list.tsx:17-32`

**Step 1: Replace categoryVariants with categoryDotColors**

In `changelog-list.tsx`, remove the `categoryVariants` Record (lines 24-32) and replace with a dot color mapping. Keep `categoryLabels` unchanged.

```tsx
// Remove this:
const categoryVariants: Record<
  ChangelogCategory,
  "default" | "secondary" | "destructive" | "outline"
> = {
  new_feature: "default",
  improvement: "secondary",
  bug_fix: "destructive",
  announcement: "outline",
};

// Add this:
const categoryDotColors: Record<ChangelogCategory, string> = {
  new_feature: "bg-green-500",
  improvement: "bg-blue-500",
  bug_fix: "bg-amber-500",
  announcement: "bg-purple-500",
};
```

**Step 2: Create a CategoryDot helper component**

Add below the constants, before `formatDate`:

```tsx
function CategoryDot({ category }: { category: ChangelogCategory }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`size-2 rounded-full ${categoryDotColors[category]}`}
      />
      <span className="text-xs text-muted-foreground">
        {categoryLabels[category]}
      </span>
    </span>
  );
}
```

**Step 3: Remove the Badge import**

Remove `import { Badge } from "@/components/ui/badge";` (line 8) since it's no longer used.

**Step 4: Run the dev server and verify the page still renders**

Run: `npm run dev:web` — visit `/dashboard/changelog`. The Badge is still referenced in the JSX so this will show an error. That's expected — we'll fix it in Task 3.

**Step 5: Commit**

```
feat(changelog): replace badge variants with category dot component
```

---

### Task 2: Add filter bar with category pills and search input

**Files:**
- Modify: `apps/web/src/features/changelog/components/changelog-list.tsx`

**Step 1: Add imports**

Add to the existing imports at the top of the file:

```tsx
import { useState, useMemo, useCallback } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
```

(Replace the existing `import { useEffect } from "react"` with `import { useEffect, useState, useMemo, useCallback } from "react"`)

**Step 2: Add filter/search state and filtering logic**

Inside `ChangelogList`, after the `useEffect` for `markSeen`, add:

```tsx
const [activeCategory, setActiveCategory] = useState<
  ChangelogCategory | "all"
>("all");
const [searchQuery, setSearchQuery] = useState("");

const filteredEntries = useMemo(() => {
  let result = entries;

  if (activeCategory !== "all") {
    result = result.filter((e) => e.category === activeCategory);
  }

  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    result = result.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.body.toLowerCase().includes(q)
    );
  }

  return result;
}, [entries, activeCategory, searchQuery]);
```

**Step 3: Add the filter bar JSX**

Between the page heading `<div>` and the `<Accordion>`, add:

```tsx
{/* Filter bar */}
<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
  <div className="flex flex-wrap gap-1.5">
    {(
      [
        "all",
        "new_feature",
        "improvement",
        "bug_fix",
        "announcement",
      ] as const
    ).map((cat) => (
      <Button
        key={cat}
        variant={activeCategory === cat ? "default" : "outline"}
        size="sm"
        onClick={() => setActiveCategory(cat)}
        className="h-8 text-xs"
      >
        {cat === "all" ? (
          "All"
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`size-1.5 rounded-full ${categoryDotColors[cat]}`}
            />
            {categoryLabels[cat]}
          </span>
        )}
      </Button>
    ))}
  </div>
  <div className="relative w-full sm:w-56">
    <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
    <Input
      placeholder="Search..."
      value={searchQuery}
      onChange={(e) => setSearchQuery(e.target.value)}
      className="h-8 pl-8 text-sm"
    />
  </div>
</div>
```

**Step 4: Commit**

```
feat(changelog): add category filter pills and search bar
```

---

### Task 3: Add hero entry component

**Files:**
- Modify: `apps/web/src/features/changelog/components/changelog-list.tsx`

**Step 1: Create the HeroEntry sub-component**

Add after the `CategoryDot` component, before `ChangelogList`:

```tsx
function HeroEntry({
  entry,
  showCategory,
}: {
  entry: ChangelogEntryWithAuthor;
  showCategory: boolean;
}) {
  return (
    <article className="rounded-lg border bg-card p-6 space-y-4">
      <div className="space-y-1">
        {showCategory && <CategoryDot category={entry.category} />}
        <h2 className="text-xl font-semibold">{entry.title}</h2>
        <p className="text-sm text-muted-foreground">
          {entry.published_at ? formatDate(entry.published_at) : ""}
          {entry.author_name && <> &middot; by {entry.author_name}</>}
        </p>
      </div>
      <div
        className="prose prose-sm dark:prose-invert max-w-none"
        dangerouslySetInnerHTML={{
          __html: DOMPurify.sanitize(entry.body),
        }}
      />
      {entry.action_url && (
        <a
          href={entry.action_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
        >
          Learn more
          <ExternalLink className="size-3.5" />
        </a>
      )}
    </article>
  );
}
```

**Step 2: Commit**

```
feat(changelog): add hero entry component
```

---

### Task 4: Add load-more pagination state

**Files:**
- Modify: `apps/web/src/features/changelog/components/changelog-list.tsx`

**Step 1: Add pagination constants and state**

Inside `ChangelogList`, after the `filteredEntries` useMemo, add:

```tsx
const PAGE_SIZE = 20;
const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

// Reset visible count when filters change
useEffect(() => {
  setVisibleCount(PAGE_SIZE);
}, [activeCategory, searchQuery]);

const showCategory = activeCategory === "all";
const heroEntry = filteredEntries[0] ?? null;
const remainingEntries = filteredEntries.slice(1);
const visibleRemaining = remainingEntries.slice(0, visibleCount - 1);
const hasMore = visibleRemaining.length < remainingEntries.length;
```

**Step 2: Commit**

```
feat(changelog): add load-more pagination state
```

---

### Task 5: Rewrite the main JSX to assemble everything

**Files:**
- Modify: `apps/web/src/features/changelog/components/changelog-list.tsx`

**Step 1: Replace the return JSX**

Replace the existing `return (...)` block (the non-empty state) with the full assembled layout:

```tsx
return (
  <div className="space-y-6">
    <div>
      <h1 className="text-3xl font-bold tracking-tight hidden md:block">
        What&apos;s New
      </h1>
    </div>

    {/* Filter bar */}
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            "all",
            "new_feature",
            "improvement",
            "bug_fix",
            "announcement",
          ] as const
        ).map((cat) => (
          <Button
            key={cat}
            variant={activeCategory === cat ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveCategory(cat)}
            className="h-8 text-xs"
          >
            {cat === "all" ? (
              "All"
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`size-1.5 rounded-full ${categoryDotColors[cat]}`}
                />
                {categoryLabels[cat]}
              </span>
            )}
          </Button>
        ))}
      </div>
      <div className="relative w-full sm:w-56">
        <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="h-8 pl-8 text-sm"
        />
      </div>
    </div>

    {/* Content */}
    {filteredEntries.length === 0 ? (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <p className="text-muted-foreground">
          {searchQuery.trim()
            ? "No results found."
            : "No updates yet. Check back soon!"}
        </p>
      </div>
    ) : (
      <div className="space-y-4">
        {/* Hero entry */}
        {heroEntry && (
          <HeroEntry entry={heroEntry} showCategory={showCategory} />
        )}

        {/* Remaining entries accordion */}
        {visibleRemaining.length > 0 && (
          <Accordion type="single" collapsible className="space-y-2">
            {visibleRemaining.map((entry) => (
              <AccordionItem
                key={entry.id}
                value={entry.id}
                className="border rounded-lg bg-card px-4"
              >
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex flex-1 items-center gap-3 pr-2">
                    <span className="text-sm font-medium text-left flex-1">
                      {entry.title}
                    </span>
                    {showCategory && (
                      <CategoryDot category={entry.category} />
                    )}
                    <span className="text-xs text-muted-foreground shrink-0">
                      {entry.published_at
                        ? formatDate(entry.published_at)
                        : ""}
                    </span>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <article className="space-y-4 pt-2">
                    <div
                      className="prose prose-sm dark:prose-invert max-w-none"
                      dangerouslySetInnerHTML={{
                        __html: DOMPurify.sanitize(entry.body),
                      }}
                    />
                    {entry.action_url && (
                      <a
                        href={entry.action_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
                      >
                        Learn more
                        <ExternalLink className="size-3.5" />
                      </a>
                    )}
                    {entry.author_name && (
                      <p className="text-xs text-muted-foreground text-right">
                        by {entry.author_name}
                      </p>
                    )}
                  </article>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}

        {/* Load more */}
        {hasMore && (
          <div className="flex justify-center pt-2">
            <Button
              variant="ghost"
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            >
              Load more updates
            </Button>
          </div>
        )}
      </div>
    )}
  </div>
);
```

**Step 2: Also update the empty-entries early return**

The existing empty state (when `entries.length === 0`) should also show the page heading consistently. Update it to match (change `space-y-8` to `space-y-6`):

```tsx
if (entries.length === 0) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight hidden md:block">
          What&apos;s New
        </h1>
      </div>
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <p className="text-muted-foreground">
          No updates yet. Check back soon!
        </p>
      </div>
    </div>
  );
}
```

**Step 3: Verify the dev server compiles without errors**

Run: `npm run dev:web` — visit `/dashboard/changelog`. Confirm:
- Filter pills render with dot colors
- Search input appears
- First entry is a hero card (expanded, no accordion)
- Remaining entries are accordion items with category dots (when "All" active)
- Selecting a category hides category dots from entries
- Load more button appears if >20 entries

**Step 4: Commit**

```
feat(changelog): complete list redesign with hero, filters, search, and pagination
```

---

### Task 6: Update CLAUDE.md documentation

**Files:**
- Modify: `apps/web/src/features/changelog/CLAUDE.md`

**Step 1: Update the changelog-list.tsx description**

In the CLAUDE.md file, update the line about `changelog-list.tsx` to reflect the new capabilities:

```markdown
- `components/changelog-list.tsx` — User-facing published entries list with category filter pills, search, hero entry for latest update, accordion for older entries, and load-more pagination (20 per page)
```

**Step 2: Commit**

```
docs: update changelog CLAUDE.md with list redesign details
```
