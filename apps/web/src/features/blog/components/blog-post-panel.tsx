"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { X, Upload, Trash2, ChevronDown, ChevronRight } from "lucide-react";
import { RichTextEditor } from "@/components/rich-text-editor";
import { createClient } from "@/lib/supabase/client";
import type { BlogPostWithAuthor } from "@/features/blog/queries";
import type { BlogCategory, BlogAuthorDisplay } from "@procraft/shared";
import {
  createBlogPost,
  updateBlogPost,
  publishBlogPost,
  unpublishBlogPost,
  deleteBlogPost,
} from "@/features/blog/admin-actions";

interface BlogPostPanelProps {
  post?: BlogPostWithAuthor | null;
  onClose: () => void;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}

function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export function BlogPostPanel({
  post,
  onClose,
  onSaved,
  onDeleted,
}: BlogPostPanelProps) {
  const router = useRouter();
  const isNew = !post;
  const isDraft = post?.status === "draft";
  const isPublished = post?.status === "published";

  const [title, setTitle] = useState(post?.title ?? "");
  const [slug, setSlug] = useState(post?.slug ?? "");
  const [body, setBody] = useState(post?.body ?? "");
  const [excerpt, setExcerpt] = useState(post?.excerpt ?? "");
  const [category, setCategory] = useState(post?.category ?? "general");
  const [authorDisplay, setAuthorDisplay] = useState<BlogAuthorDisplay>(
    (post?.author_display as BlogAuthorDisplay) ?? "profile"
  );
  const [authorDisplayName, setAuthorDisplayName] = useState(
    post?.author_display_name ?? ""
  );
  const [coverImageUrl, setCoverImageUrl] = useState(
    post?.cover_image_url ?? ""
  );
  const [metaTitle, setMetaTitle] = useState(post?.meta_title ?? "");
  const [metaDescription, setMetaDescription] = useState(
    post?.meta_description ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [seoOpen, setSeoOpen] = useState(false);

  // Auto-generate slug from title in create mode
  useEffect(() => {
    if (isNew && title) {
      setSlug(generateSlug(title));
    }
  }, [title, isNew]);

  // Reset form when switching posts
  useEffect(() => {
    setTitle(post?.title ?? "");
    setSlug(post?.slug ?? "");
    setBody(post?.body ?? "");
    setExcerpt(post?.excerpt ?? "");
    setCategory(post?.category ?? "general");
    setAuthorDisplay((post?.author_display as BlogAuthorDisplay) ?? "profile");
    setAuthorDisplayName(post?.author_display_name ?? "");
    setCoverImageUrl(post?.cover_image_url ?? "");
    setMetaTitle(post?.meta_title ?? "");
    setMetaDescription(post?.meta_description ?? "");
  }, [post?.id]);

  async function uploadImage(file: File, path: string): Promise<string> {
    const supabase = createClient();
    const { error } = await supabase.storage
      .from("blog-images")
      .upload(path, file, { upsert: true });

    if (error) throw error;

    const {
      data: { publicUrl },
    } = supabase.storage.from("blog-images").getPublicUrl(path);

    return publicUrl;
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingCover(true);
    try {
      const ext = file.name.split(".").pop() ?? "jpg";
      const path = `covers/${crypto.randomUUID()}.${ext}`;
      const url = await uploadImage(file, path);
      setCoverImageUrl(url);
      toast.success("Cover image uploaded");
    } catch {
      toast.error("Failed to upload cover image");
    }
    setUploadingCover(false);
    e.target.value = "";
  }

  async function handleInlineImageUpload(file: File): Promise<string> {
    const ext = file.name.split(".").pop() ?? "jpg";
    const path = `inline/${crypto.randomUUID()}.${ext}`;
    return uploadImage(file, path);
  }

  function getFormInput() {
    return {
      title,
      slug,
      body,
      excerpt: excerpt || undefined,
      category,
      author_display: authorDisplay,
      author_display_name: authorDisplay === "custom" ? authorDisplayName : null,
      cover_image_url: coverImageUrl || null,
      meta_title: metaTitle || null,
      meta_description: metaDescription || null,
    };
  }

  async function handleCreate(publish: boolean) {
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }
    if (!slug.trim()) {
      toast.error("Slug is required");
      return;
    }
    if (authorDisplay === "custom" && !authorDisplayName.trim()) {
      toast.error("Display name is required for custom author");
      return;
    }
    setSaving(true);
    const result = await createBlogPost(getFormInput());
    if (result.error) {
      toast.error(result.error);
    } else if (result.id) {
      if (publish) {
        const pubResult = await publishBlogPost(result.id);
        if (pubResult.error) {
          toast.error(pubResult.error);
        } else {
          toast.success("Blog post published");
        }
      } else {
        toast.success("Draft saved");
      }
      onSaved(result.id);
    }
    setSaving(false);
  }

  async function handleUpdate() {
    if (!post || !title.trim()) return;
    if (authorDisplay === "custom" && !authorDisplayName.trim()) {
      toast.error("Display name is required for custom author");
      return;
    }
    setSaving(true);
    const result = await updateBlogPost(post.id, getFormInput());
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Post updated");
      router.refresh();
    }
    setSaving(false);
  }

  async function handlePublish() {
    if (!post) return;
    if (authorDisplay === "custom" && !authorDisplayName.trim()) {
      toast.error("Display name is required for custom author");
      return;
    }
    setSaving(true);
    const updateResult = await updateBlogPost(post.id, getFormInput());
    if (updateResult.error) {
      toast.error(updateResult.error);
      setSaving(false);
      return;
    }
    const result = await publishBlogPost(post.id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Blog post published");
      router.refresh();
    }
    setSaving(false);
  }

  async function handleUnpublish() {
    if (!post) return;
    setSaving(true);
    const result = await unpublishBlogPost(post.id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Post unpublished");
      router.refresh();
    }
    setSaving(false);
  }

  async function handleDelete() {
    if (!post) return;
    setDeleting(true);
    setSaving(true);
    const result = await deleteBlogPost(post.id);
    if (result.error) {
      toast.error(result.error);
      setDeleting(false);
    } else {
      toast.success("Post deleted");
      onDeleted();
    }
    setSaving(false);
  }

  return (
    <div className="flex flex-col h-full">
      {/* Sticky header */}
      <div className="shrink-0 p-4 md:p-6 pb-4 border-b bg-background">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">
            {isNew ? "New Blog Post" : "Edit Blog Post"}
          </h2>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            onClick={onClose}
          >
            <X className="size-4" />
            <span className="sr-only">Close</span>
          </Button>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 pt-4 space-y-6">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="panel-title">Title</Label>
            <Input
              id="panel-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Blog post title"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="panel-slug">URL Slug</Label>
            <Input
              id="panel-slug"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="blog-post-url-slug"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="panel-category">Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as BlogCategory)}>
                <SelectTrigger id="panel-category">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} align="start">
                  <SelectItem value="general">General</SelectItem>
                  <SelectItem value="product">Product</SelectItem>
                  <SelectItem value="technical">Technical</SelectItem>
                  <SelectItem value="community">Community</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="panel-author">Post as</Label>
              <Select
                value={authorDisplay}
                onValueChange={(v) => {
                  const mode = v as BlogAuthorDisplay;
                  setAuthorDisplay(mode);
                  if (mode === "custom" && !authorDisplayName) {
                    setAuthorDisplayName(post?.author_name ?? "");
                  }
                }}
              >
                <SelectTrigger id="panel-author">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} align="start">
                  <SelectItem value="profile">
                    Profile{post?.author_name ? ` (${post.author_name})` : ""}
                  </SelectItem>
                  <SelectItem value="custom">Custom name</SelectItem>
                  <SelectItem value="hidden">Hidden</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {authorDisplay === "custom" && (
            <div className="space-y-2">
              <Label htmlFor="panel-author-name">Display name</Label>
              <Input
                id="panel-author-name"
                value={authorDisplayName}
                onChange={(e) => setAuthorDisplayName(e.target.value)}
                placeholder="Enter display name"
              />
            </div>
          )}

          {/* Cover image */}
          <div className="space-y-2">
            <Label>
              Cover Image{" "}
              <span className="text-muted-foreground font-normal">
                (optional)
              </span>
            </Label>
            {coverImageUrl ? (
              <div className="relative rounded-lg overflow-hidden border">
                <img
                  src={coverImageUrl}
                  alt="Cover preview"
                  className="w-full h-40 object-cover"
                />
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  className="absolute top-2 right-2 size-8"
                  onClick={() => setCoverImageUrl("")}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center h-32 rounded-lg border-2 border-dashed cursor-pointer hover:bg-muted/50 transition-colors">
                <Upload className="size-6 text-muted-foreground mb-2" />
                <span className="text-sm text-muted-foreground">
                  {uploadingCover ? "Uploading..." : "Click to upload"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={handleCoverUpload}
                  disabled={uploadingCover}
                />
              </label>
            )}
          </div>

          <div className="space-y-2">
            <Label>Body</Label>
            <RichTextEditor
              content={body}
              onChange={setBody}
              placeholder="Write your blog post..."
              onImageUpload={handleInlineImageUpload}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="panel-excerpt">
              Excerpt{" "}
              <span className="text-muted-foreground font-normal">
                (optional)
              </span>
            </Label>
            <Textarea
              id="panel-excerpt"
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              placeholder="Brief summary for post cards..."
              rows={3}
            />
          </div>

          {/* SEO section */}
          <div className="border rounded-lg">
            <button
              type="button"
              className="flex items-center justify-between w-full p-3 text-sm font-medium hover:bg-muted/50 transition-colors"
              onClick={() => setSeoOpen(!seoOpen)}
            >
              <span>SEO Settings</span>
              {seoOpen ? (
                <ChevronDown className="size-4" />
              ) : (
                <ChevronRight className="size-4" />
              )}
            </button>
            {seoOpen && (
              <div className="p-3 pt-0 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="panel-meta-title">
                    Meta Title{" "}
                    <span className="text-muted-foreground font-normal">
                      (optional)
                    </span>
                  </Label>
                  <Input
                    id="panel-meta-title"
                    value={metaTitle}
                    onChange={(e) => setMetaTitle(e.target.value)}
                    placeholder="Custom title for search engines"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="panel-meta-desc">
                    Meta Description{" "}
                    <span className="text-muted-foreground font-normal">
                      (optional)
                    </span>
                  </Label>
                  <Textarea
                    id="panel-meta-desc"
                    value={metaDescription}
                    onChange={(e) => setMetaDescription(e.target.value)}
                    placeholder="Custom description for search engines"
                    rows={2}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sticky footer */}
      <div className="shrink-0 border-t p-4 md:p-6 pt-4 bg-background">
        <div className="flex items-center justify-between">
          <div>
            {!isNew && !deleting && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    disabled={saving}
                  >
                    Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this blog post?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently delete &ldquo;{post?.title}
                      &rdquo;. This action cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDelete}>
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
          <div className="flex items-center gap-2">
            {deleting ? (
              <Button disabled>Deleting...</Button>
            ) : (
              <>
                {isNew && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => handleCreate(false)}
                      disabled={saving}
                    >
                      {saving ? "Saving..." : "Save Draft"}
                    </Button>
                    <Button
                      onClick={() => handleCreate(true)}
                      disabled={saving}
                    >
                      {saving ? "Publishing..." : "Publish"}
                    </Button>
                  </>
                )}

                {isDraft && (
                  <>
                    <Button
                      variant="outline"
                      onClick={handleUpdate}
                      disabled={saving}
                    >
                      {saving ? "Saving..." : "Save"}
                    </Button>
                    <Button onClick={handlePublish} disabled={saving}>
                      {saving ? "Publishing..." : "Publish"}
                    </Button>
                  </>
                )}

                {isPublished && (
                  <>
                    <Button
                      variant="outline"
                      onClick={handleUnpublish}
                      disabled={saving}
                    >
                      {saving ? "Unpublishing..." : "Unpublish"}
                    </Button>
                    <Button onClick={handleUpdate} disabled={saving}>
                      {saving ? "Saving..." : "Save"}
                    </Button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
