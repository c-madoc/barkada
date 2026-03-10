"use client";

import { useRef } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ViewSwitcher } from "./view-switcher";
import { ChangelogVersionTable } from "@/features/changelog/components/changelog-version-table";
import { AnnouncementTable } from "@/features/announcements/components/announcement-table";
import { BlogPostTable } from "@/features/blog/components/blog-post-table";
import type { ChangelogVersionWithItems } from "@/features/changelog/queries";
import type { AnnouncementWithAuthor } from "@/features/announcements/queries";
import type { BlogPostWithAuthor } from "@/features/blog/queries";

type View = "changelog" | "announcements" | "blog";

interface UpdatesContentProps {
  versions: ChangelogVersionWithItems[];
  announcements: AnnouncementWithAuthor[];
  blogPosts: BlogPostWithAuthor[];
  blogEnabled: boolean;
  counts: { changelog: number; announcements: number; blog: number };
}

export function UpdatesContent({
  versions,
  announcements,
  blogPosts,
  blogEnabled,
  counts,
}: UpdatesContentProps) {
  const searchParams = useSearchParams();
  const rawView = (searchParams.get("view") as View) || "changelog";
  const view = rawView === "blog" && !blogEnabled ? "changelog" : rawView;

  const changelogRef = useRef<{ openNew: () => void }>(null);
  const announcementRef = useRef<{ openNew: () => void }>(null);

  return (
    <>
      <div className="flex items-center justify-between">
        <ViewSwitcher counts={counts} blogEnabled={blogEnabled} />
        {view === "changelog" && (
          <Button onClick={() => changelogRef.current?.openNew()}>
            New Version
          </Button>
        )}
        {view === "announcements" && (
          <Button onClick={() => announcementRef.current?.openNew()}>
            New Announcement
          </Button>
        )}
      </div>

      {view === "changelog" && (
        <ChangelogVersionTable ref={changelogRef} versions={versions} />
      )}
      {view === "announcements" && (
        <AnnouncementTable ref={announcementRef} announcements={announcements} />
      )}
      {view === "blog" && blogEnabled && (
        <BlogPostTable initialPosts={blogPosts} />
      )}
    </>
  );
}
