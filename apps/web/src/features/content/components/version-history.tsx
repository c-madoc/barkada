"use client";

import { useState } from "react";
import type { ContentPageVersion } from "@/features/content/queries";
import { renameContentVersion, deleteContentVersion } from "@/features/content/actions";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ChevronRight, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface VersionHistoryProps {
  versions: ContentPageVersion[];
  activeVersionId: string | null;
  onSelectVersion: (version: ContentPageVersion) => void;
  onRefresh: () => void;
}

function formatRelativeDate(dateStr: string): string {
  const date = new Date(dateStr);
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function VersionHistory({ versions, activeVersionId, onSelectVersion, onRefresh }: VersionHistoryProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [loading, setLoading] = useState(false);
  const [deleteVersionId, setDeleteVersionId] = useState<string | null>(null);

  const deleteTarget = versions.find((v) => v.id === deleteVersionId);

  function startEditing(version: ContentPageVersion) {
    setEditingId(version.id);
    setEditName(version.name);
  }

  async function handleRename(versionId: string) {
    if (!editName.trim()) {
      setEditingId(null);
      return;
    }
    setLoading(true);
    const result = await renameContentVersion(versionId, editName);
    if (result.error) toast.error(result.error);
    else { toast.success("Version renamed"); onRefresh(); }
    setEditingId(null);
    setLoading(false);
  }

  async function handleDelete() {
    if (!deleteVersionId) return;
    setLoading(true);
    const result = await deleteContentVersion(deleteVersionId);
    if (result.error) toast.error(result.error);
    else { toast.success("Version deleted"); onRefresh(); }
    setDeleteVersionId(null);
    setLoading(false);
  }

  return (
    <>
      <Collapsible>
        <CollapsibleTrigger asChild>
          <Button
            variant="ghost"
            className="group flex w-full items-center justify-start gap-2 px-2"
          >
            <ChevronRight className="size-4 transition-transform group-data-[state=open]:rotate-90" />
            <span className="text-sm font-medium">Version history</span>
            <Badge variant="secondary" className="ml-1">{versions.length}</Badge>
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          {versions.length === 0 ? (
            <p className="px-2 py-4 text-sm text-muted-foreground">
              No versions yet. Versions are created automatically when you save.
            </p>
          ) : (
            <div className="mt-1 space-y-1">
              {versions.map((version) => (
                <button
                  key={version.id}
                  type="button"
                  disabled={loading || editingId === version.id}
                  onClick={() => onSelectVersion(version)}
                  className={cn(
                    "group/row flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left",
                    activeVersionId === version.id
                      ? "bg-accent"
                      : "hover:bg-accent/50"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    {editingId === version.id ? (
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onBlur={() => handleRename(version.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleRename(version.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="h-7 text-sm"
                        autoFocus
                        disabled={loading}
                      />
                    ) : (
                      <span className="truncate text-sm">
                        {version.name}
                      </span>
                    )}
                  </div>
                  <span className="hidden shrink-0 text-sm text-muted-foreground sm:inline">
                    {formatRelativeDate(version.created_at)}
                  </span>
                  {version.editor_name && (
                    <span className="hidden shrink-0 text-sm text-muted-foreground sm:inline">
                      by {version.editor_name}
                    </span>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0 opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-foreground"
                    disabled={loading || editingId === version.id}
                    onClick={(e) => { e.stopPropagation(); startEditing(version); }}
                    title="Rename version"
                    asChild
                  >
                    <span><Pencil className="size-3 text-muted-foreground transition-colors hover:text-foreground" /></span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0 opacity-0 transition-opacity group-hover/row:opacity-100 hover:bg-destructive/10 hover:text-destructive"
                    disabled={loading}
                    onClick={(e) => { e.stopPropagation(); setDeleteVersionId(version.id); }}
                    title="Delete version"
                    asChild
                  >
                    <span><Trash2 className="size-3.5 transition-colors" /></span>
                  </Button>
                </button>
              ))}
            </div>
          )}
        </CollapsibleContent>
      </Collapsible>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteVersionId} onOpenChange={(open) => !open && setDeleteVersionId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this version?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {deleteTarget?.name}. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={loading}
              className={cn("bg-destructive text-destructive-foreground hover:bg-destructive/90")}
            >
              {loading ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
