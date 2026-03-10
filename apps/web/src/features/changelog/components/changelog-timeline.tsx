"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { Bell, Check, Megaphone, Pencil } from "lucide-react";
import type { ChangelogItemType } from "@procraft/shared";
import type { ChangelogVersionWithItems } from "@/features/changelog/queries";
import type { AnnouncementWithAuthor } from "@/features/announcements/queries";
import type { BlogPostWithAuthor } from "@/features/blog/queries";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useChangelogUnread } from "@/features/changelog/use-changelog-unread";
import { useChangelog } from "@/features/changelog/use-changelog";
import { updateNotificationPreferences } from "@/features/settings/actions";
import { toast } from "sonner";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const typeLabels: Record<ChangelogItemType, string> = {
  new_feature: "New",
  improvement: "Improved",
  bug_fix: "Fixed",
  deprecated: "Deprecated",
};

const typeColors: Record<
  ChangelogItemType,
  { text: string; bg: string; border: string }
> = {
  new_feature: {
    text: "text-green-400",
    bg: "bg-green-500/10",
    border: "border-green-500/20",
  },
  improvement: {
    text: "text-blue-400",
    bg: "bg-blue-500/10",
    border: "border-blue-500/20",
  },
  bug_fix: {
    text: "text-amber-400",
    bg: "bg-amber-500/10",
    border: "border-amber-500/20",
  },
  deprecated: {
    text: "text-red-400",
    bg: "bg-red-500/10",
    border: "border-red-500/20",
  },
};

const categoryColors: Record<
  string,
  { text: string; bg: string; border: string }
> = {
  general: {
    text: "text-purple-400",
    bg: "bg-purple-500/10",
    border: "border-purple-500/20",
  },
  maintenance: {
    text: "text-orange-400",
    bg: "bg-orange-500/10",
    border: "border-orange-500/20",
  },
  community: {
    text: "text-teal-400",
    bg: "bg-teal-500/10",
    border: "border-teal-500/20",
  },
  event: {
    text: "text-pink-400",
    bg: "bg-pink-500/10",
    border: "border-pink-500/20",
  },
};

type FilterValue = ChangelogItemType | "all" | "announcements" | "blog";

const filterOptions: { value: FilterValue; label: string }[] = [
  { value: "all", label: "All" },
  { value: "announcements", label: "Announcements" },
  { value: "blog", label: "Blog" },
  { value: "new_feature", label: "New" },
  { value: "improvement", label: "Improved" },
  { value: "bug_fix", label: "Fixed" },
  { value: "deprecated", label: "Deprecated" },
];

// ---------------------------------------------------------------------------
// Feed item types
// ---------------------------------------------------------------------------

type FeedItem =
  | { kind: "changelog"; data: ChangelogVersionWithItems }
  | { kind: "announcement"; data: AnnouncementWithAuthor }
  | { kind: "blog"; data: BlogPostWithAuthor };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDate(dateString: string): string {
  return new Date(dateString + "T00:00:00").toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateTime(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

function TypeBadge({ type }: { type: ChangelogItemType }) {
  const colors = typeColors[type];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium tracking-wide ${colors.bg} ${colors.text} ${colors.border}`}
    >
      {typeLabels[type]}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface ChangelogTimelineProps {
  initialVersions: ChangelogVersionWithItems[];
  initialAnnouncements: AnnouncementWithAuthor[];
  initialBlogPosts: BlogPostWithAuthor[];
  isSubscribed: boolean;
  notificationPreferences: {
    product_updates: boolean;
    marketing: boolean;
    security_alerts: boolean;
  };
}

export function ChangelogTimeline({
  initialVersions,
  initialAnnouncements,
  initialBlogPosts,
  isSubscribed: initialSubscribed,
  notificationPreferences,
}: ChangelogTimelineProps) {
  const { markSeen } = useChangelogUnread();
  const { versions, announcements } = useChangelog(
    initialVersions,
    initialAnnouncements
  );

  const [blogPosts] = useState(initialBlogPosts);

  useEffect(() => {
    markSeen();
  }, [markSeen]);

  const [subscribed, setSubscribed] = useState(initialSubscribed);
  const [subscribing, setSubscribing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterValue>("all");

  // Build the mixed feed, sorted by published_at DESC
  const feed = useMemo<FeedItem[]>(() => {
    return [
      ...versions.map(
        (v) => ({ kind: "changelog" as const, data: v })
      ),
      ...announcements.map(
        (a) => ({ kind: "announcement" as const, data: a })
      ),
      ...blogPosts.map(
        (b) => ({ kind: "blog" as const, data: b })
      ),
    ].sort((a, b) => {
      const dateA = a.data.published_at;
      const dateB = b.data.published_at;
      return new Date(dateB ?? 0).getTime() - new Date(dateA ?? 0).getTime();
    });
  }, [versions, announcements, blogPosts]);

  // Apply active filter to the feed
  const filteredFeed = useMemo<FeedItem[]>(() => {
    if (activeFilter === "all") return feed;

    if (activeFilter === "announcements") {
      return feed.filter((item) => item.kind === "announcement");
    }

    if (activeFilter === "blog") {
      return feed.filter((item) => item.kind === "blog");
    }

    // Changelog item type filter — only show changelog versions that have
    // items of this type, and filter down to those items only.
    return feed
      .filter((item) => item.kind === "changelog")
      .map((item) => {
        const version = item.data as ChangelogVersionWithItems;
        return {
          kind: "changelog" as const,
          data: {
            ...version,
            items: version.items.filter((i) => i.type === activeFilter),
          },
        };
      })
      .filter((item) => item.data.items.length > 0);
  }, [feed, activeFilter]);

  const handleSubscriptionToggle = useCallback(
    async (newValue: boolean) => {
      setSubscribed(newValue);
      setSubscribing(true);
      const formData = new FormData();
      formData.set("product_updates", String(newValue));
      formData.set("marketing", String(notificationPreferences.marketing));
      const result = await updateNotificationPreferences(formData);
      if (result.error) {
        toast.error(result.error);
        setSubscribed(!newValue);
      }
      setSubscribing(false);
    },
    [notificationPreferences.marketing]
  );

  if (versions.length === 0 && announcements.length === 0 && blogPosts.length === 0) {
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

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-widest text-primary mb-3 font-mono">
            Updates
          </p>
          <h1 className="text-3xl font-bold tracking-tight hidden md:block">
            What&apos;s New
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            All the latest updates, announcements, and changes.
          </p>
        </div>

        {/* Subscription UI — inline on desktop, stacked on mobile */}
        <div className="flex items-center gap-2 md:mt-6 shrink-0">
          {subscribed ? (
            <>
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Check className="size-3.5" />
                Subscribed
              </span>
              <span className="text-muted-foreground/40">&middot;</span>
              <button
                onClick={() => handleSubscriptionToggle(false)}
                disabled={subscribing}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
              >
                Unsubscribe
              </button>
            </>
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleSubscriptionToggle(true)}
              disabled={subscribing}
              className="h-8 gap-1.5"
            >
              <Bell className="size-3.5" />
              Subscribe to updates
            </Button>
          )}
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5">
        {filterOptions.filter((o) => o.value !== "blog" || blogPosts.length > 0).map((option) => (
          <Button
            key={option.value}
            variant={activeFilter === option.value ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveFilter(option.value)}
            className="h-8 rounded-full text-xs px-4"
            aria-pressed={activeFilter === option.value}
          >
            {option.label}
          </Button>
        ))}
      </div>

      {/* Timeline */}
      {filteredFeed.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-muted-foreground">
            No updates match this filter.
          </p>
        </div>
      ) : (
        <div className="relative">
          {filteredFeed.map((feedItem, index) => {
            const isFirst = index === 0;
            const isLast = index === filteredFeed.length - 1;

            if (feedItem.kind === "announcement") {
              return (
                <AnnouncementCard
                  key={`announcement-${feedItem.data.id}`}
                  announcement={feedItem.data}
                  isLast={isLast}
                />
              );
            }

            if (feedItem.kind === "blog") {
              return (
                <BlogCard
                  key={`blog-${feedItem.data.id}`}
                  post={feedItem.data}
                  isLast={isLast}
                />
              );
            }

            const version = feedItem.data;
            return (
              <div
                key={`changelog-${version.id}`}
                className="relative pl-8 pb-14 last:pb-0"
              >
                {/* Timeline line */}
                {!isLast && (
                  <div className="absolute left-[5px] top-3 bottom-0 w-px bg-gradient-to-b from-border via-border to-transparent" />
                )}

                {/* Timeline dot */}
                <div
                  className={`absolute left-0 top-1.5 size-[11px] rounded-full border-2 bg-background ${
                    isFirst
                      ? "border-primary shadow-[0_0_0_3px_hsl(var(--primary)/0.15)]"
                      : "border-muted-foreground/30"
                  }`}
                />

                {/* Version header */}
                <div className="flex items-center gap-3 mb-4 flex-wrap">
                  <span className="font-mono text-lg font-medium">
                    {version.version}
                  </span>
                  {version.tag && (
                    <Badge
                      variant={
                        version.tag === "Major" ? "destructive" : "secondary"
                      }
                      className="text-[10px] font-mono uppercase tracking-wide"
                    >
                      {version.tag}
                    </Badge>
                  )}
                  <span className="text-sm text-muted-foreground">
                    {formatDate(version.date)}
                  </span>
                </div>

                {/* Items */}
                <div className="space-y-2">
                  {version.items.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border bg-card p-4 transition-all hover:bg-accent/50 hover:translate-x-0.5"
                    >
                      <div className="flex items-center gap-2.5 mb-1.5">
                        <TypeBadge type={item.type} />
                        <span className="text-sm font-medium">
                          {item.title}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-sm font-light text-muted-foreground leading-relaxed">
                          {item.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Announcement card — rendered inline in the timeline
// ---------------------------------------------------------------------------

function AnnouncementCard({
  announcement,
  isLast,
}: {
  announcement: AnnouncementWithAuthor;
  isLast: boolean;
}) {
  return (
    <div className="relative pl-10 pb-14 last:pb-0">
      {/* Timeline line */}
      {!isLast && (
        <div className="absolute left-[11px] top-3 bottom-0 w-px bg-gradient-to-b from-border via-border to-transparent" />
      )}

      {/* Timeline dot — Megaphone icon */}
      <div className="absolute left-0 top-1 flex size-6 items-center justify-center rounded-full border border-amber-400/40 bg-gradient-to-br from-amber-300/20 to-yellow-500/20">
        <Megaphone className="size-3 text-amber-500 dark:text-amber-400" />
      </div>

      <div className="rounded-xl border bg-card p-4 hover:translate-x-0.5 transition-all space-y-3">
        {/* Category badge + date */}
        <div className="flex items-center gap-2 flex-wrap">
          {announcement.category && (
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                categoryColors[announcement.category]?.bg,
                categoryColors[announcement.category]?.text,
                categoryColors[announcement.category]?.border
              )}
            >
              {announcement.category.charAt(0).toUpperCase() +
                announcement.category.slice(1)}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="text-lg font-semibold">{announcement.title}</h3>

        {/* Body — rendered HTML */}
        {announcement.body && (
          <div
            className="prose prose-sm dark:prose-invert max-w-none"
            dangerouslySetInnerHTML={{ __html: announcement.body }}
          />
        )}

        {/* Optional image */}
        {announcement.image_url && (
          <img
            src={announcement.image_url}
            alt=""
            className="rounded-lg max-h-64 object-cover"
          />
        )}

        {/* Date */}
        {announcement.published_at && (
          <p className="text-sm text-muted-foreground font-light">
            {formatDateTime(announcement.published_at)}
          </p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Blog card — rendered inline in the timeline, links to /blog/[slug]
// ---------------------------------------------------------------------------

function BlogCard({
  post,
  isLast,
}: {
  post: BlogPostWithAuthor;
  isLast: boolean;
}) {
  const excerpt = post.excerpt || (post.body ? stripHtml(post.body) : "");
  const displayExcerpt =
    excerpt.length > 200 ? excerpt.slice(0, 200) + "..." : excerpt;

  return (
    <div className="relative pl-10 pb-14 last:pb-0">
      {/* Timeline line */}
      {!isLast && (
        <div className="absolute left-[11px] top-3 bottom-0 w-px bg-gradient-to-b from-border via-border to-transparent" />
      )}

      {/* Timeline dot — Pencil icon */}
      <div className="absolute left-0 top-1 flex size-6 items-center justify-center rounded-full border border-sky-400/40 bg-gradient-to-br from-sky-300/20 to-blue-500/20">
        <Pencil className="size-3 text-sky-500 dark:text-sky-400" />
      </div>

      <Link
        href={`/blog/${post.slug}`}
        className="block rounded-xl border bg-card p-4 hover:bg-accent/50 hover:translate-x-0.5 transition-all space-y-3"
      >
        {/* Blog badge + date */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium border-sky-500/20 bg-sky-500/10 text-sky-400">
            Blog
          </span>
          {post.published_at && (
            <span className="text-sm text-muted-foreground font-light">
              {formatDateTime(post.published_at)}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="text-lg font-semibold">{post.title}</h3>

        {/* Excerpt */}
        {displayExcerpt && (
          <p className="text-sm font-light text-muted-foreground leading-relaxed">
            {displayExcerpt}
          </p>
        )}

        {/* Author */}
        {post.author_name && (
          <p className="text-xs text-muted-foreground">
            by {post.author_name}
          </p>
        )}
      </Link>
    </div>
  );
}
