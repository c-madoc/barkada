"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { parseISO, format } from "date-fns";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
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
import { Plus, Pencil, Trash2, X, GripVertical } from "lucide-react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis, restrictToParentElement } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import type { ChangelogItemType } from "@procraft/shared";
import type {
  ChangelogVersionWithItems,
  ChangelogItemRow,
} from "@/features/changelog/queries";
import {
  createChangelogVersion,
  updateChangelogVersion,
  publishChangelogVersion,
  unpublishChangelogVersion,
  deleteChangelogVersion,
  createChangelogItem,
  updateChangelogItem,
  deleteChangelogItem,
  reorderChangelogItems,
} from "@/features/changelog/actions";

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

function SortableItem({
  item,
  onEdit,
  onDelete,
  disabled,
}: {
  item: ChangelogItemRow;
  onEdit: (item: ChangelogItemRow) => void;
  onDelete: (id: string) => void;
  disabled: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const colors = typeColors[item.type];

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-start gap-3 rounded-lg border p-3 bg-background ${
        isDragging ? "z-50 shadow-lg ring-2 ring-primary/20 opacity-90" : ""
      }`}
    >
      <button
        type="button"
        className="pt-0.5 text-muted-foreground/40 hover:text-muted-foreground cursor-grab active:cursor-grabbing touch-none"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" />
      </button>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium ${colors.bg} ${colors.text} ${colors.border}`}
          >
            {typeLabels[item.type]}
          </span>
          <span className="text-sm font-medium truncate">{item.title}</span>
        </div>
        {item.description && (
          <p className="text-xs text-muted-foreground line-clamp-2">
            {item.description}
          </p>
        )}
      </div>
      <div className="flex shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button
          variant="ghost"
          size="icon"
          className="size-8 text-muted-foreground hover:text-foreground"
          onClick={() => onEdit(item)}
          disabled={disabled}
        >
          <Pencil className="size-3.5" />
          <span className="sr-only">Edit</span>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-8 text-destructive hover:text-destructive hover:bg-destructive/10"
          onClick={() => onDelete(item.id)}
          disabled={disabled}
        >
          <Trash2 className="size-3.5" />
          <span className="sr-only">Delete</span>
        </Button>
      </div>
    </div>
  );
}

interface ChangelogVersionPanelProps {
  version: ChangelogVersionWithItems | null;
  onClose: () => void;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}

export function ChangelogVersionPanel({
  version,
  onClose,
  onSaved,
  onDeleted,
}: ChangelogVersionPanelProps) {
  const router = useRouter();
  const isNew = !version;
  const isDraft = version?.status === "draft";
  const isPublished = version?.status === "published";

  const [versionName, setVersionName] = useState(version?.version ?? "");
  const [date, setDate] = useState(
    version?.date ?? format(new Date(), "yyyy-MM-dd")
  );
  const [tag, setTag] = useState(version?.tag ?? "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [showNewItem, setShowNewItem] = useState(false);
  const [newItemType, setNewItemType] = useState<ChangelogItemType>("new_feature");
  const [newItemTitle, setNewItemTitle] = useState("");
  const [newItemDescription, setNewItemDescription] = useState("");

  // Sync form state when version prop arrives after router.refresh()
  // (handles race: panel remounts with null version, then data arrives)
  useEffect(() => {
    if (version) {
      setVersionName(version.version);
      setDate(version.date);
      setTag(version.tag ?? "");
    }
  }, [version?.id]);

  // Local items state for optimistic drag-and-drop reordering
  const [items, setItems] = useState(version?.items ?? []);
  useEffect(() => {
    setItems(version?.items ?? []);
  }, [version?.items]);

  // Inline editing state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemType, setEditItemType] = useState<ChangelogItemType>("new_feature");
  const [editItemTitle, setEditItemTitle] = useState("");
  const [editItemDescription, setEditItemDescription] = useState("");

  function startEditing(item: ChangelogItemRow) {
    setEditingItemId(item.id);
    setEditItemType(item.type);
    setEditItemTitle(item.title);
    setEditItemDescription(item.description);
  }

  function cancelEditing() {
    setEditingItemId(null);
    setEditItemTitle("");
    setEditItemDescription("");
  }

  async function handleUpdateItem() {
    if (!editingItemId || !editItemTitle.trim()) return;
    setSaving(true);
    const result = await updateChangelogItem(editingItemId, {
      type: editItemType,
      title: editItemTitle,
      description: editItemDescription,
    });
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Change updated");
      cancelEditing();
      router.refresh();
    }
    setSaving(false);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = items.findIndex((i) => i.id === active.id);
    const newIndex = items.findIndex((i) => i.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(items, oldIndex, newIndex);
    setItems(reordered);

    const updates = reordered.map((item, index) => ({
      id: item.id,
      sort_order: index,
    }));

    const result = await reorderChangelogItems(updates);
    if (result.error) {
      toast.error("Failed to reorder");
      router.refresh();
    }
  }

  async function handleCreateVersion(publish: boolean) {
    if (!versionName.trim()) {
      toast.error("Version name is required");
      return;
    }
    setSaving(true);
    const result = await createChangelogVersion({
      version: versionName,
      date,
      tag: tag || null,
    });
    if (result.error) {
      toast.error(result.error);
    } else if (result.id) {
      if (publish) {
        const pubResult = await publishChangelogVersion(result.id);
        if (pubResult.error) {
          toast.error(pubResult.error);
        } else {
          toast.success("Version published");
        }
      } else {
        toast.success("Draft saved");
      }
      onSaved(result.id);
    }
    setSaving(false);
  }

  async function handleUpdateVersion() {
    if (!version || !versionName.trim()) return;
    setSaving(true);
    const result = await updateChangelogVersion(version.id, {
      version: versionName,
      date,
      tag: tag || null,
    });
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Version updated");
      router.refresh();
    }
    setSaving(false);
  }

  async function handlePublish() {
    if (!version) return;
    setSaving(true);
    const updateResult = await updateChangelogVersion(version.id, {
      version: versionName,
      date,
      tag: tag || null,
    });
    if (updateResult.error) {
      toast.error(updateResult.error);
      setSaving(false);
      return;
    }
    const result = await publishChangelogVersion(version.id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Version published");
      router.refresh();
    }
    setSaving(false);
  }

  async function handleUnpublish() {
    if (!version) return;
    setSaving(true);
    const result = await unpublishChangelogVersion(version.id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Version unpublished");
      router.refresh();
    }
    setSaving(false);
  }

  async function handleDelete() {
    if (!version) return;
    setDeleting(true);
    setSaving(true);
    const result = await deleteChangelogVersion(version.id);
    if (result.error) {
      toast.error(result.error);
      setDeleting(false);
    } else {
      toast.success("Version deleted");
      onDeleted();
    }
    setSaving(false);
  }

  async function handleAddItem() {
    if (!version || !newItemTitle.trim()) return;
    setSaving(true);
    const result = await createChangelogItem({
      versionId: version.id,
      type: newItemType,
      title: newItemTitle,
      description: newItemDescription,
    });
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Change added");
      setNewItemTitle("");
      setNewItemDescription("");
      setNewItemType("new_feature");
      setShowNewItem(false);
      router.refresh();
    }
    setSaving(false);
  }

  async function handleDeleteItem(itemId: string) {
    setSaving(true);
    const result = await deleteChangelogItem(itemId);
    if (result.error) {
      toast.error(result.error);
    } else {
      router.refresh();
    }
    setSaving(false);
  }

  return (
    <div className="flex flex-col h-full">
      {/* Sticky header */}
      <div className="shrink-0 p-4 md:p-6 pb-4 border-b bg-background">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">
            {isNew ? "New Version" : version.version}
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
        {/* Version metadata */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="panel-version">Version</Label>
              <Input
                id="panel-version"
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                placeholder="e.g. 3.2.0"
              />
            </div>
            <div className="space-y-2">
              <Label>Date</Label>
              <DatePicker
                value={date ? parseISO(date) : undefined}
                onChange={(d) =>
                  setDate(
                    d
                      ? format(d, "yyyy-MM-dd")
                      : format(new Date(), "yyyy-MM-dd")
                  )
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="panel-tag">Tag</Label>
              <Select value={tag} onValueChange={setTag}>
                <SelectTrigger id="panel-tag">
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} align="start">
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="Latest">Latest</SelectItem>
                  <SelectItem value="Major">Major</SelectItem>
                  <SelectItem value="Beta">Beta</SelectItem>
                  <SelectItem value="Hotfix">Hotfix</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Items section - only after version is created */}
        {!isNew && (
          <>
            <Separator />

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  Changes ({items.length})
                </h3>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowNewItem(true)}
                  disabled={showNewItem}
                >
                  <Plus className="size-4 mr-1.5" />
                  Add change
                </Button>
              </div>

              {/* New item form */}
              {showNewItem && (
                <div className="rounded-lg border border-dashed p-4 space-y-3">
                  <div className="flex gap-3">
                    <Select
                      value={newItemType}
                      onValueChange={(v) =>
                        setNewItemType(v as ChangelogItemType)
                      }
                    >
                      <SelectTrigger className="w-[130px] shrink-0">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent
                        position="popper"
                        sideOffset={4}
                        align="start"
                      >
                        <SelectItem value="new_feature">New</SelectItem>
                        <SelectItem value="improvement">Improved</SelectItem>
                        <SelectItem value="bug_fix">Fixed</SelectItem>
                        <SelectItem value="deprecated">Deprecated</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      placeholder="Title"
                      value={newItemTitle}
                      onChange={(e) => setNewItemTitle(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddItem()}
                    />
                  </div>
                  <Textarea
                    placeholder="Description (optional)"
                    value={newItemDescription}
                    onChange={(e) => setNewItemDescription(e.target.value)}
                    rows={2}
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowNewItem(false);
                        setNewItemTitle("");
                        setNewItemDescription("");
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleAddItem}
                      disabled={saving || !newItemTitle.trim()}
                    >
                      {saving ? "Adding..." : "Add"}
                    </Button>
                  </div>
                </div>
              )}

              {/* Items list */}
              {items.length === 0 && !showNewItem ? (
                <div className="text-center py-8">
                  <p className="text-sm font-medium text-muted-foreground">
                    No changes yet
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Add your first change to this version.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => setShowNewItem(true)}
                  >
                    <Plus className="size-4 mr-1.5" />
                    Add change
                  </Button>
                </div>
              ) : (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  modifiers={[restrictToVerticalAxis, restrictToParentElement]}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={items.map((i) => i.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-2">
                      {items.map((item) =>
                        editingItemId === item.id ? (
                          <div
                            key={item.id}
                            className="rounded-lg border border-primary/30 p-4 space-y-3"
                          >
                            <div className="flex gap-3">
                              <Select
                                value={editItemType}
                                onValueChange={(v) =>
                                  setEditItemType(v as ChangelogItemType)
                                }
                              >
                                <SelectTrigger className="w-[130px] shrink-0">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent
                                  position="popper"
                                  sideOffset={4}
                                  align="start"
                                >
                                  <SelectItem value="new_feature">New</SelectItem>
                                  <SelectItem value="improvement">Improved</SelectItem>
                                  <SelectItem value="bug_fix">Fixed</SelectItem>
                                  <SelectItem value="deprecated">Deprecated</SelectItem>
                                </SelectContent>
                              </Select>
                              <Input
                                value={editItemTitle}
                                onChange={(e) => setEditItemTitle(e.target.value)}
                                onKeyDown={(e) =>
                                  e.key === "Enter" && handleUpdateItem()
                                }
                              />
                            </div>
                            <Textarea
                              placeholder="Description (optional)"
                              value={editItemDescription}
                              onChange={(e) =>
                                setEditItemDescription(e.target.value)
                              }
                              rows={2}
                            />
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={cancelEditing}
                              >
                                Cancel
                              </Button>
                              <Button
                                size="sm"
                                onClick={handleUpdateItem}
                                disabled={saving || !editItemTitle.trim()}
                              >
                                {saving ? "Saving..." : "Save"}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <SortableItem
                            key={item.id}
                            item={item}
                            onEdit={startEditing}
                            onDelete={handleDeleteItem}
                            disabled={saving}
                          />
                        )
                      )}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </div>
          </>
        )}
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
                    <AlertDialogTitle>Delete this version?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently delete {version?.version} and all
                      its changes. This action cannot be undone.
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
                      onClick={() => handleCreateVersion(false)}
                      disabled={saving}
                    >
                      {saving ? "Saving..." : "Save Draft"}
                    </Button>
                    <Button
                      onClick={() => handleCreateVersion(true)}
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
                      onClick={handleUpdateVersion}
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
                    <Button onClick={handleUpdateVersion} disabled={saving}>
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
