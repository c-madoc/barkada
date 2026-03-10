import { createClient } from "@/lib/supabase/server";
import { getPublishedChangelogVersions } from "@/features/changelog/queries";
import { getPublishedAnnouncements } from "@/features/announcements/queries";
import { getPublishedBlogPosts } from "@/features/blog/queries";
import { ChangelogTimeline } from "@/features/changelog/components/changelog-timeline";

const DEFAULT_PREFERENCES = {
  product_updates: true,
  marketing: true,
  security_alerts: true,
};

export default async function ChangelogPage() {
  const supabase = await createClient();

  const [versions, announcements, blogPosts, { data: userData }, { data: blogSetting }] =
    await Promise.all([
      getPublishedChangelogVersions(),
      getPublishedAnnouncements(),
      getPublishedBlogPosts(),
      supabase.auth.getUser(),
      supabase
        .from("app_settings")
        .select("value")
        .eq("key", "blog_enabled")
        .single(),
    ]);

  const blogEnabled = blogSetting?.value !== false;

  let preferences = DEFAULT_PREFERENCES;

  if (userData?.user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("notification_preferences")
      .eq("id", userData.user.id)
      .single();

    if (profile?.notification_preferences) {
      preferences = {
        ...DEFAULT_PREFERENCES,
        ...(profile.notification_preferences as Record<string, boolean>),
      };
    }
  }

  return (
    <ChangelogTimeline
      initialVersions={versions}
      initialAnnouncements={announcements}
      initialBlogPosts={blogEnabled ? blogPosts : []}
      isSubscribed={preferences.product_updates}
      notificationPreferences={preferences}
    />
  );
}
