import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { BlogPostWithAuthor } from "@/features/blog/queries";

const categoryBadgeColors: Record<string, string> = {
  general: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  product: "bg-purple-500/10 text-purple-500 border-purple-500/20",
  technical: "bg-amber-500/10 text-amber-500 border-amber-500/20",
  community: "bg-teal-500/10 text-teal-500 border-teal-500/20",
};

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

interface BlogPostCardProps {
  post: BlogPostWithAuthor;
}

export function BlogPostCard({ post }: BlogPostCardProps) {
  const initials = post.author_display === "profile"
    ? post.author_name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "";

  return (
    <Link
      href={`/blog/${post.slug}`}
      className="group block rounded-xl hover:translate-x-0.5 transition-all"
    >
      {/* Cover image */}
      {post.cover_image_url ? (
        <div className="aspect-video overflow-hidden rounded-xl">
          <img
            src={post.cover_image_url}
            alt={post.title}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        </div>
      ) : (
        <div className="aspect-video rounded-xl bg-gradient-to-br from-muted to-muted/50" />
      )}

      <div className="mt-4 space-y-2">
        {/* Category badge */}
        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium ${
            categoryBadgeColors[post.category] ?? ""
          }`}
        >
          {post.category.charAt(0).toUpperCase() + post.category.slice(1)}
        </span>

        {/* Title */}
        <h2 className="text-xl font-semibold line-clamp-2">{post.title}</h2>

        {/* Excerpt */}
        {post.excerpt && (
          <p className="text-muted-foreground line-clamp-3 font-light">
            {post.excerpt}
          </p>
        )}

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
      </div>
    </Link>
  );
}
