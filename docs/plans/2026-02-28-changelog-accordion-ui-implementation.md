# Changelog Accordion UI Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the flat changelog list with an accordion UI where entries collapse/expand, showing title + date when collapsed and full content + metadata footer when expanded.

**Architecture:** Rewrite `changelog-list.tsx` to use the existing ShadCN Accordion component in single-item mode. The page component and server actions remain unchanged.

**Tech Stack:** ShadCN Accordion (Radix UI), Tailwind CSS v4, DOMPurify

---

### Task 1: Rewrite changelog-list.tsx to use Accordion

**Files:**
- Modify: `apps/web/src/features/changelog/components/changelog-list.tsx`

**Step 1: Replace the component implementation**

Replace the entire content of `changelog-list.tsx` with:

```tsx
"use client";

import DOMPurify from "isomorphic-dompurify";
import { ExternalLink } from "lucide-react";
import type { ChangelogCategory } from "@procraft/shared";
import type { ChangelogEntryWithAuthor } from "@/features/changelog/queries";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const categoryLabels: Record<ChangelogCategory, string> = {
  new_feature: "New Feature",
  improvement: "Improvement",
  bug_fix: "Bug Fix",
  announcement: "Announcement",
};

const categoryVariants: Record<
  ChangelogCategory,
  "default" | "secondary" | "destructive" | "outline"
> = {
  new_feature: "default",
  improvement: "secondary",
  bug_fix: "destructive",
  announcement: "outline",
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
      <div className="space-y-8">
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

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight hidden md:block">
          What&apos;s New
        </h1>
      </div>
      <Accordion type="single" defaultValue={entries[0].id} collapsible>
        {entries.map((entry) => (
          <AccordionItem key={entry.id} value={entry.id}>
            <AccordionTrigger className="hover:no-underline">
              <div className="flex flex-1 items-baseline justify-between gap-4 pr-2">
                <span className="text-base font-semibold text-left">
                  {entry.title}
                </span>
                <span className="text-sm text-muted-foreground shrink-0">
                  {entry.published_at ? formatDate(entry.published_at) : ""}
                </span>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <div className="space-y-4 pt-2">
                <div
                  className="prose prose-sm dark:prose-invert max-w-none"
                  dangerouslySetInnerHTML={{
                    __html: DOMPurify.sanitize(entry.body),
                  }}
                />
                {entry.action_url && (
                  <a
                    href={entry.action_url}
                    className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
                  >
                    Learn more
                    <ExternalLink className="size-3.5" />
                  </a>
                )}
                <div className="flex items-center justify-between pt-2 border-t">
                  <Badge variant={categoryVariants[entry.category]}>
                    {categoryLabels[entry.category]}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {entry.published_at
                      ? `Published ${formatDate(entry.published_at)}`
                      : ""}
                    {entry.author_name ? ` by ${entry.author_name}` : ""}
                  </span>
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
```

**Key changes from current implementation:**
- Replaced `Separator`-separated list with `Accordion` in `type="single"` mode
- `defaultValue={entries[0].id}` opens the most recent entry
- `collapsible` allows closing all items (user can collapse the open one)
- Trigger shows title (left) + date (right) — no badge
- `hover:no-underline` on trigger overrides default ShadCN underline-on-hover
- Content shows: body → optional learn more link → footer with badge + published date + author
- Footer uses `border-t` separator to visually separate metadata from content
- Removed `Separator` import (no longer needed)

**Step 2: Verify the build compiles**

Run: `npm run build:web`
Expected: Build succeeds with no type errors

**Step 3: Visually verify in browser**

Run: `npm run dev:web`
Check: Navigate to `/dashboard/changelog`
Expected:
- First (most recent) entry is expanded by default
- Collapsed entries show title on left, date on right, chevron
- Expanding an entry collapses the previous one
- Expanded entry shows body content, optional link, then footer with badge + date + author
- Smooth expand/collapse animation

**Step 4: Commit**

```bash
git add apps/web/src/features/changelog/components/changelog-list.tsx
git commit -m "feat(web): redesign changelog page with accordion UI

Replace flat changelog list with collapsible accordion cards.
Collapsed state shows title + date. Expanded shows body content
with category badge and author in footer. Most recent entry
opens by default."
```
