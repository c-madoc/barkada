import { getAllChangelogVersions } from "@/features/changelog/queries";
import { getAllAnnouncements } from "@/features/announcements/queries";
import { getAllBlogPosts } from "@/features/blog/queries";
import { createClient } from "@/lib/supabase/server";
import { UpdatesContent } from "./updates-content";

export default async function AdminUpdatesPage() {
  const supabase = await createClient();

  const [versions, announcements, blogPosts, blogSetting] = await Promise.all([
    getAllChangelogVersions(),
    getAllAnnouncements(),
    getAllBlogPosts(),
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "blog_enabled")
      .single(),
  ]);

  const blogEnabled = blogSetting.data?.value === true;

  const counts = {
    changelog: versions.length,
    announcements: announcements.length,
    blog: blogPosts.length,
  };

  return (
    <div className="space-y-8">
      <div className="hidden md:flex md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Updates</h1>
          <p className="text-muted-foreground">
            Manage changelog, announcements, and blog posts.
          </p>
        </div>
      </div>

      <UpdatesContent
        versions={versions}
        announcements={announcements}
        blogPosts={blogPosts}
        blogEnabled={blogEnabled}
        counts={counts}
      />
    </div>
  );
}
