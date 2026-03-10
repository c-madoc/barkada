"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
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
import { X } from "lucide-react";
import { RichTextEditor } from "@/components/rich-text-editor";
import type { AnnouncementWithAuthor } from "@/features/announcements/queries";
import {
  createAnnouncement,
  updateAnnouncement,
  publishAnnouncement,
  unpublishAnnouncement,
  deleteAnnouncement,
} from "@/features/announcements/actions";

interface AnnouncementPanelProps {
  announcement?: AnnouncementWithAuthor | null;
  onClose: () => void;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}

export function AnnouncementPanel({
  announcement,
  onClose,
  onSaved,
  onDeleted,
}: AnnouncementPanelProps) {
  const router = useRouter();
  const isNew = !announcement;
  const isDraft = announcement?.status === "draft";
  const isPublished = announcement?.status === "published";

  const [title, setTitle] = useState(announcement?.title ?? "");
  const [body, setBody] = useState(announcement?.body ?? "");
  const [category, setCategory] = useState<string>(
    announcement?.category ?? "none"
  );
  const [imageUrl, setImageUrl] = useState(announcement?.image_url ?? "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Reset form when switching announcements
  useEffect(() => {
    setTitle(announcement?.title ?? "");
    setBody(announcement?.body ?? "");
    setCategory(announcement?.category ?? "none");
    setImageUrl(announcement?.image_url ?? "");
  }, [announcement?.id]);

  async function handleCreate(publish: boolean) {
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }
    setSaving(true);
    const result = await createAnnouncement({
      title,
      body,
      category: category === "none" ? null : category,
    });
    if (result.error) {
      toast.error(result.error);
    } else if (result.id) {
      // Save image_url if provided
      if (imageUrl.trim()) {
        await updateAnnouncement(result.id, { image_url: imageUrl || null });
      }
      if (publish) {
        const pubResult = await publishAnnouncement(result.id);
        if (pubResult.error) {
          toast.error(pubResult.error);
        } else {
          toast.success("Announcement published");
        }
      } else {
        toast.success("Draft saved");
      }
      onSaved(result.id);
    }
    setSaving(false);
  }

  async function handleUpdate() {
    if (!announcement || !title.trim()) return;
    setSaving(true);
    const result = await updateAnnouncement(announcement.id, {
      title,
      body,
      category: category === "none" ? null : category,
      image_url: imageUrl || null,
    });
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Announcement updated");
      router.refresh();
    }
    setSaving(false);
  }

  async function handlePublish() {
    if (!announcement) return;
    setSaving(true);
    const updateResult = await updateAnnouncement(announcement.id, {
      title,
      body,
      category: category === "none" ? null : category,
      image_url: imageUrl || null,
    });
    if (updateResult.error) {
      toast.error(updateResult.error);
      setSaving(false);
      return;
    }
    const result = await publishAnnouncement(announcement.id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Announcement published");
      router.refresh();
    }
    setSaving(false);
  }

  async function handleUnpublish() {
    if (!announcement) return;
    setSaving(true);
    const result = await unpublishAnnouncement(announcement.id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Announcement unpublished");
      router.refresh();
    }
    setSaving(false);
  }

  async function handleDelete() {
    if (!announcement) return;
    setDeleting(true);
    setSaving(true);
    const result = await deleteAnnouncement(announcement.id);
    if (result.error) {
      toast.error(result.error);
      setDeleting(false);
    } else {
      toast.success("Announcement deleted");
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
            {isNew ? "New Announcement" : "Edit Announcement"}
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
              placeholder="Announcement title"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="panel-category">Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="panel-category">
                <SelectValue placeholder="None" />
              </SelectTrigger>
              <SelectContent position="popper" sideOffset={4} align="start">
                <SelectItem value="none">None</SelectItem>
                <SelectItem value="general">General</SelectItem>
                <SelectItem value="maintenance">Maintenance</SelectItem>
                <SelectItem value="community">Community</SelectItem>
                <SelectItem value="event">Event</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Body</Label>
            <RichTextEditor
              content={body}
              onChange={setBody}
              placeholder="Write your announcement..."
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="panel-image">
              Image URL{" "}
              <span className="text-muted-foreground font-normal">
                (optional)
              </span>
            </Label>
            <Input
              id="panel-image"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://example.com/image.jpg"
            />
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
                    <AlertDialogTitle>
                      Delete this announcement?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently delete &ldquo;{announcement?.title}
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
