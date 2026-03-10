"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { updateContentPage } from "@/features/content/actions";
import { toast } from "sonner";
import type { ContentPage, ContentPageVersion } from "@/features/content/queries";
import { VersionHistory } from "@/features/content/components/version-history";
import {
  Bold,
  Italic,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Link as LinkIcon,
  Undo,
  Redo,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ContentEditorProps {
  pages: ContentPage[];
  versions: ContentPageVersion[];
}

function EditorToolbar({
  editor,
  expanded,
  onToggleExpand,
}: {
  editor: ReturnType<typeof useEditor> | null;
  expanded?: boolean;
  onToggleExpand?: () => void;
}) {
  if (!editor) return null;

  const tools = [
    {
      icon: Bold,
      action: () => editor.chain().focus().toggleBold().run(),
      active: editor.isActive("bold"),
      label: "Bold",
    },
    {
      icon: Italic,
      action: () => editor.chain().focus().toggleItalic().run(),
      active: editor.isActive("italic"),
      label: "Italic",
    },
    {
      icon: Heading2,
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      active: editor.isActive("heading", { level: 2 }),
      label: "Heading 2",
    },
    {
      icon: Heading3,
      action: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
      active: editor.isActive("heading", { level: 3 }),
      label: "Heading 3",
    },
    {
      icon: List,
      action: () => editor.chain().focus().toggleBulletList().run(),
      active: editor.isActive("bulletList"),
      label: "Bullet list",
    },
    {
      icon: ListOrdered,
      action: () => editor.chain().focus().toggleOrderedList().run(),
      active: editor.isActive("orderedList"),
      label: "Ordered list",
    },
    {
      icon: Quote,
      action: () => editor.chain().focus().toggleBlockquote().run(),
      active: editor.isActive("blockquote"),
      label: "Blockquote",
    },
    {
      icon: LinkIcon,
      action: () => {
        const url = window.prompt("URL:");
        if (url) {
          editor.chain().focus().setLink({ href: url }).run();
        }
      },
      active: editor.isActive("link"),
      label: "Link",
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-1 border-b p-2">
      {tools.map((tool) => (
        <Button
          key={tool.label}
          type="button"
          variant="ghost"
          size="icon"
          className={cn("size-8", tool.active && "bg-accent")}
          onClick={tool.action}
          title={tool.label}
        >
          <tool.icon className="size-4" />
        </Button>
      ))}
      <div className="ml-auto flex items-center gap-1">
        {onToggleExpand && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={onToggleExpand}
            title={expanded ? "Collapse editor" : "Expand editor"}
          >
            {expanded ? (
              <Minimize2 className="size-4" />
            ) : (
              <Maximize2 className="size-4" />
            )}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          title="Undo"
        >
          <Undo className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          title="Redo"
        >
          <Redo className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export function ContentEditor({ pages, versions }: ContentEditorProps) {
  const router = useRouter();
  const [selectedSlug, setSelectedSlug] = useState(pages[0]?.slug ?? "");
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [dialogExited, setDialogExited] = useState(true);
  const [previewingVersion, setPreviewingVersion] = useState<ContentPageVersion | null>(null);

  const showInlineEditor = !expanded && dialogExited;

  const selectedPage = pages.find((p) => p.slug === selectedSlug);
  const selectedVersions = versions.filter((v) => v.slug === selectedSlug);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false }),
      Placeholder.configure({ placeholder: "Start writing content..." }),
    ],
    content: selectedPage?.content ?? "",
    editorProps: {
      attributes: {
        class:
          "prose prose-sm dark:prose-invert max-w-none p-4 focus:outline-none",
      },
    },
  });

  // Sync editor when server content changes (e.g. after restore)
  const lastServerContent = useRef(selectedPage?.content ?? "");
  useEffect(() => {
    const serverContent = selectedPage?.content ?? "";
    if (editor && serverContent !== lastServerContent.current) {
      lastServerContent.current = serverContent;
      editor.commands.setContent(serverContent);
    }
  }, [editor, selectedPage?.content]);

  const handlePageChange = useCallback(
    (slug: string) => {
      setSelectedSlug(slug);
      setPreviewingVersion(null);
      const page = pages.find((p) => p.slug === slug);
      editor?.commands.setContent(page?.content ?? "");
    },
    [editor, pages]
  );

  function handleCancelPreview() {
    setPreviewingVersion(null);
    editor?.commands.setContent(selectedPage?.content ?? "");
  }

  async function handleSave() {
    if (!editor || !selectedSlug) return;
    setSaving(true);

    const html = editor.getHTML();
    // TipTap returns "<p></p>" for empty content — normalize to empty string
    const content = html === "<p></p>" ? "" : html;
    const result = await updateContentPage(selectedSlug, content);

    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Content saved");
      setPreviewingVersion(null);
      router.refresh();
    }
    setSaving(false);
  }

  const updatedAt = selectedPage?.updated_at
    ? new Date(selectedPage.updated_at).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : null;

  return (
    <>
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="hidden md:block">Content</CardTitle>
          <CardDescription>
            Edit public content pages. Changes are published immediately on
            save.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Select value={selectedSlug} onValueChange={handlePageChange}>
              <SelectTrigger className="w-full sm:w-64">
                <SelectValue placeholder="Select a page" />
              </SelectTrigger>
              <SelectContent position="popper" sideOffset={4} align="start">
                {pages.map((page) => (
                  <SelectItem key={page.slug} value={page.slug}>
                    {page.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {showInlineEditor && (
              <div className="flex flex-col rounded-md border overflow-hidden max-h-[calc(100vh-22rem)] min-h-48">
                <EditorToolbar
                  editor={editor}
                  expanded={false}
                  onToggleExpand={() => { setExpanded(true); setDialogExited(false); }}
                />
                <div
                  className="flex flex-1 flex-col overflow-y-auto cursor-text"
                  onClick={() => editor?.commands.focus()}
                >
                  <EditorContent editor={editor} />
                </div>
              </div>
            )}

            {!showInlineEditor && (
              <div className="flex items-center justify-center rounded-md border border-dashed p-6 text-sm text-muted-foreground">
                Editing in expanded view...
              </div>
            )}

            <div className="flex items-center justify-between">
              <div>
                {previewingVersion ? (
                  <p className="text-sm font-medium text-blue-600 dark:text-blue-400">
                    Previewing &ldquo;{previewingVersion.name}&rdquo;
                  </p>
                ) : (
                  updatedAt && (
                    <p className="text-sm text-muted-foreground">
                      Last updated
                      {selectedPage?.editor_name
                        ? ` by ${selectedPage.editor_name}`
                        : ""}{" "}
                      {updatedAt}
                    </p>
                  )
                )}
              </div>
              {showInlineEditor && (
                <div className="flex items-center gap-2">
                  {previewingVersion && (
                    <Button variant="outline" onClick={handleCancelPreview}>
                      Cancel
                    </Button>
                  )}
                  <Button onClick={handleSave} disabled={saving}>
                    {saving ? "Saving..." : "Save changes"}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <VersionHistory
        versions={selectedVersions}
        activeVersionId={previewingVersion?.id ?? null}
        onSelectVersion={(version) => {
          setPreviewingVersion(version);
          editor?.commands.setContent(version.content);
        }}
        onRefresh={() => router.refresh()}
      />
    </div>

      <Dialog open={expanded} onOpenChange={(open) => { if (!open) setExpanded(false); }}>
        <DialogContent
          className="flex h-[90vh] max-w-[calc(100%-3rem)] flex-col sm:max-w-5xl"
          onCloseAutoFocus={() => setDialogExited(true)}
        >
          <DialogHeader>
            <DialogTitle>
              {selectedPage?.title ?? "Content Editor"}
            </DialogTitle>
            <DialogDescription>
              Edit content below. Changes are published immediately on save.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-1 flex-col rounded-md border overflow-hidden min-h-0">
            <EditorToolbar
              editor={editor}
              expanded={true}
              onToggleExpand={() => setExpanded(false)}
            />
            <div
              className="flex flex-1 flex-col overflow-y-auto cursor-text"
              onClick={() => editor?.commands.focus()}
            >
              <EditorContent editor={editor} />
            </div>
          </div>
          <DialogFooter className="sm:justify-between">
            <div>
              {previewingVersion ? (
                <p className="text-sm font-medium text-blue-600 dark:text-blue-400">
                  Previewing &ldquo;{previewingVersion.name}&rdquo;
                </p>
              ) : (
                updatedAt && (
                  <p className="text-sm text-muted-foreground">
                    Last updated
                    {selectedPage?.editor_name
                      ? ` by ${selectedPage.editor_name}`
                      : ""}{" "}
                    {updatedAt}
                  </p>
                )
              )}
            </div>
            <div className="flex items-center gap-2">
              {previewingVersion && (
                <Button variant="outline" onClick={handleCancelPreview}>
                  Cancel
                </Button>
              )}
              <Button onClick={handleSave} disabled={saving}>
                {saving ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
