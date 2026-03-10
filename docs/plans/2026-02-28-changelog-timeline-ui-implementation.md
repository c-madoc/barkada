# Changelog Timeline UI Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Rewrite the user-facing changelog from a boring accordion list to an editorial vertical timeline with category-colored dots and always-visible content.

**Architecture:** Single file rewrite — replace the Accordion-based `ChangelogList` component with a custom timeline layout using Tailwind utility classes. No new dependencies, no new files.

**Tech Stack:** React, Tailwind CSS v4, DOMPurify, existing ShadCN Badge

**Design doc:** `docs/plans/2026-02-28-changelog-timeline-ui-design.md`

---

### Task 1: Rewrite ChangelogList to timeline layout

**Files:**
- Modify: `apps/web/src/features/changelog/components/changelog-list.tsx`

**Step 1: Replace the component**

Rewrite the entire `changelog-list.tsx` file. Remove the Accordion imports and replace with a timeline layout.

Key implementation details:

- **Timeline structure:** Use `relative` container with a `border-l-2 border-muted` on the left. Each entry is positioned with `pl-8 relative` and the dot is `absolute left-[-9px]`.
- **Category color map** — replace the `categoryVariants` (ShadCN badge variants) with a color config object:

```tsx
const categoryConfig: Record<ChangelogCategory, { label: string; dotColor: string; badgeClass: string }> = {
  new_feature: {
    label: "New Feature",
    dotColor: "bg-emerald-500",
    badgeClass: "bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20",
  },
  improvement: {
    label: "Improvement",
    dotColor: "bg-blue-500",
    badgeClass: "bg-blue-500/10 text-blue-500 hover:bg-blue-500/20",
  },
  bug_fix: {
    label: "Bug Fix",
    dotColor: "bg-amber-500",
    badgeClass: "bg-amber-500/10 text-amber-500 hover:bg-amber-500/20",
  },
  announcement: {
    label: "Announcement",
    dotColor: "bg-violet-500",
    badgeClass: "bg-violet-500/10 text-violet-500 hover:bg-violet-500/20",
  },
};
```

- **Timeline dot:** `absolute left-[-9px] top-1 size-4 rounded-full border-2 border-background` with the category `dotColor`.
- **Date:** `text-xs text-muted-foreground` above the entry content (inside the padded area).
- **Category badge:** Use ShadCN `Badge` with `variant="outline"` and override with `badgeClass` for category-specific soft colors.
- **Title:** `text-lg font-semibold` (bumped from `text-base`).
- **Body:** Always visible. Keep `prose prose-sm dark:prose-invert max-w-none` with DOMPurify sanitization.
- **Action URL:** Keep "Learn more" link with `ExternalLink` icon.
- **Author:** Keep `text-xs text-muted-foreground`.
- **Entry spacing:** Each entry gets `pb-10 last:pb-0` for generous breathing room.
- **Empty state:** Keep as-is (no timeline, just the message).
- **Page header:** Keep as-is (`text-center`, hidden on mobile).

Full replacement code:

```tsx
"use client";

import DOMPurify from "isomorphic-dompurify";
import { ExternalLink } from "lucide-react";
import type { ChangelogCategory } from "@procraft/shared";
import type { ChangelogEntryWithAuthor } from "@/features/changelog/queries";
import { Badge } from "@/components/ui/badge";

const categoryConfig: Record<
  ChangelogCategory,
  { label: string; dotColor: string; badgeClass: string }
> = {
  new_feature: {
    label: "New Feature",
    dotColor: "bg-emerald-500",
    badgeClass: "bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20",
  },
  improvement: {
    label: "Improvement",
    dotColor: "bg-blue-500",
    badgeClass: "bg-blue-500/10 text-blue-500 hover:bg-blue-500/20",
  },
  bug_fix: {
    label: "Bug Fix",
    dotColor: "bg-amber-500",
    badgeClass: "bg-amber-500/10 text-amber-500 hover:bg-amber-500/20",
  },
  announcement: {
    label: "Announcement",
    dotColor: "bg-violet-500",
    badgeClass: "bg-violet-500/10 text-violet-500 hover:bg-violet-500/20",
  },
};

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

interface ChangelogListProps {
  entries: ChangelogEntryWithAuthor[];
}

export function ChangelogList({ entries }: ChangelogListProps) {
  if (entries.length === 0) {
    return (
      <div className="mx-auto max-w-2xl space-y-8">
        <div className="text-center">
          <h1 className="text-3xl font-bold tracking-tight hidden md:block">
            Changelog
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

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight hidden md:block">
          Changelog
        </h1>
        <p className="text-sm text-muted-foreground hidden md:block mt-1">
          The latest updates and improvements
        </p>
      </div>

      <div className="relative border-l-2 border-muted ml-2">
        {entries.map((entry) => {
          const config = categoryConfig[entry.category];
          return (
            <div key={entry.id} className="relative pl-8 pb-10 last:pb-0">
              {/* Timeline dot */}
              <div
                className={`absolute left-[-9px] top-1 size-4 rounded-full border-2 border-background ${config.dotColor}`}
              />

              {/* Date */}
              <p className="text-xs text-muted-foreground mb-2">
                {entry.published_at ? formatDate(entry.published_at) : ""}
              </p>

              {/* Category badge */}
              <Badge
                variant="outline"
                className={`text-xs border-0 mb-3 ${config.badgeClass}`}
              >
                {config.label}
              </Badge>

              {/* Title */}
              <h3 className="text-lg font-semibold mb-3">{entry.title}</h3>

              {/* Body */}
              {entry.body && (
                <div
                  className="prose prose-sm dark:prose-invert max-w-none mb-3"
                  dangerouslySetInnerHTML={{
                    __html: DOMPurify.sanitize(entry.body),
                  }}
                />
              )}

              {/* Action URL */}
              {entry.action_url && (
                <a
                  href={entry.action_url}
                  className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline mb-3"
                >
                  Learn more
                  <ExternalLink className="size-3.5" />
                </a>
              )}

              {/* Author */}
              <p className="text-xs text-muted-foreground">
                Posted by {entry.author_name}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
```

**Step 2: Visual check**

Run: `npm run dev:web`

Navigate to `/dashboard/changelog` and verify:
- Timeline line appears on the left
- Category-colored dots sit on the line
- Date, badge, title, body, author all render correctly
- Content is always visible (no accordion collapse)
- Responsive: looks good on mobile (320px+) and desktop
- Empty state still works when no entries exist

**Step 3: Commit**

```bash
git add apps/web/src/features/changelog/components/changelog-list.tsx
git commit -m "feat(web): redesign changelog to timeline layout with category-colored dots"
```
