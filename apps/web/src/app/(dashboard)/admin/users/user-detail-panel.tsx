"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Ban, ShieldOff, KeyRound, Trash2, Pencil, Copy, Check, X, LogIn, Shield, UserPen, Settings, Activity, Search } from "lucide-react";
import type { AdminUser, UserActivity } from "@/features/admin/types";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { StatusBadge, RelativeTime } from "./shared";
import { RoleSelect } from "./role-select";

const supabase = createClient();

interface UserDetailContentProps {
  user: AdminUser;
  currentUserId: string;
  fetchUserActivity: (userId: string, offset?: number) => Promise<UserActivity[]>;
  onSuspend: (userId: string) => void;
  onUnsuspend: (userId: string) => void;
  onResetPassword: (userId: string) => void;
  onDelete: (userId: string) => void;
  onEdit: (userId: string) => void;
  onClose: () => void;
}

function CopyableId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button onClick={handleCopy} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground font-mono">
      {id.slice(0, 8)}...
      {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
    </button>
  );
}

function getCategoryIcon(category: string) {
  switch (category) {
    case "auth": return LogIn;
    case "admin": return Shield;
    case "profile": return UserPen;
    case "settings": return Settings;
    default: return Activity;
  }
}

function ActivityItem({ activity }: { activity: UserActivity }) {
  const Icon = getCategoryIcon(activity.category);

  return (
    <div className="flex items-start gap-3 py-2">
      <div className="mt-0.5 shrink-0 rounded-full bg-muted p-1.5">
        <Icon className="size-3 text-muted-foreground" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm">{activity.description || activity.action}</p>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <RelativeTime date={activity.created_at} />
          {activity.actor_name && (
            <span>by {activity.actor_name}</span>
          )}
          {activity.ip_address && (
            <span className="font-mono">{activity.ip_address}</span>
          )}
        </div>
      </div>
    </div>
  );
}

function ActivityLogContent({
  activity,
  fullName,
  onLoadMore,
  loadingMore,
}: {
  activity: UserActivity[];
  fullName: string;
  onLoadMore: () => void;
  loadingMore: boolean;
}) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const hasMore = activity.length >= 20 && activity.length % 20 === 0;

  const categories = useMemo(() => {
    const cats = new Set(activity.map((a) => a.category));
    return Array.from(cats).sort();
  }, [activity]);

  const filtered = useMemo(() => {
    return activity.filter((a) => {
      if (categoryFilter && a.category !== categoryFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          (a.description || a.action).toLowerCase().includes(q) ||
          (a.actor_name || "").toLowerCase().includes(q) ||
          (a.ip_address || "").toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activity, search, categoryFilter]);

  const grouped = useMemo(() => {
    const groups: { date: string; items: UserActivity[] }[] = [];
    let currentDate = "";
    for (const a of filtered) {
      const date = new Date(a.created_at).toLocaleDateString("en-US", {
        weekday: "short",
        month: "long",
        day: "numeric",
        year: "numeric",
      });
      if (date !== currentDate) {
        currentDate = date;
        groups.push({ date, items: [a] });
      } else {
        groups[groups.length - 1].items.push(a);
      }
    }
    return groups;
  }, [filtered]);

  return (
    <>
      {/* Search & category filters */}
      <div className="space-y-3 pb-4 border-b px-4 md:px-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            placeholder="Search activity..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        {categories.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                categoryFilter === null
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
              onClick={() => setCategoryFilter(null)}
            >
              All ({activity.length})
            </button>
            {categories.map((cat) => {
              const count = activity.filter((a) => a.category === cat).length;
              const Icon = getCategoryIcon(cat);
              return (
                <button
                  key={cat}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                    categoryFilter === cat
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  }`}
                  onClick={() => setCategoryFilter(categoryFilter === cat ? null : cat)}
                >
                  <Icon className="size-3" />
                  <span className="capitalize">{cat}</span>
                  <span className="opacity-70">({count})</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Grouped activity list */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4">
        {grouped.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <Search className="size-8 mb-3 opacity-40" />
            <p className="text-sm font-medium">No matching activity</p>
            <p className="text-xs mt-1">Try adjusting your search or filters</p>
          </div>
        ) : (
          <div className="space-y-6">
            {grouped.map((group) => (
              <div key={group.date}>
                <p className="text-xs font-medium text-muted-foreground mb-2 sticky top-0 bg-background py-1">
                  {group.date}
                </p>
                <div className="divide-y">
                  {group.items.map((a) => (
                    <ActivityItem key={a.id} activity={a} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {hasMore && (
          <Button
            variant="ghost"
            size="sm"
            className="w-full mt-4"
            onClick={onLoadMore}
            disabled={loadingMore}
          >
            {loadingMore ? "Loading..." : "Load more"}
          </Button>
        )}
      </div>

      {/* Footer with count when filtering */}
      {(search || categoryFilter) && (
        <div className="text-xs text-muted-foreground px-4 md:px-6 pt-3 border-t">
          Showing {filtered.length} of {activity.length} activities
        </div>
      )}
    </>
  );
}

function ActivityLogDialog({
  activity,
  fullName,
  onLoadMore,
  loadingMore,
}: {
  activity: UserActivity[];
  fullName: string;
  onLoadMore: () => void;
  loadingMore: boolean;
}) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <Drawer>
        <DrawerTrigger asChild>
          <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground">
            View all
          </Button>
        </DrawerTrigger>
        <DrawerContent className="h-[90vh]">
          <DrawerHeader className="px-4">
            <DrawerTitle>Activity Log</DrawerTitle>
          </DrawerHeader>
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <ActivityLogContent
              activity={activity}
              fullName={fullName}
              onLoadMore={onLoadMore}
              loadingMore={loadingMore}
            />
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground">
          View all
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col gap-0">
        <DialogHeader className="pb-4">
          <DialogTitle>Activity Log &mdash; {fullName}</DialogTitle>
        </DialogHeader>
        <ActivityLogContent
          activity={activity}
          fullName={fullName}
          onLoadMore={onLoadMore}
          loadingMore={loadingMore}
        />
      </DialogContent>
    </Dialog>
  );
}

export function UserDetailContent({
  user,
  currentUserId,
  fetchUserActivity,
  onSuspend,
  onUnsuspend,
  onResetPassword,
  onDelete,
  onEdit,
  onClose,
}: UserDetailContentProps) {
  const [activity, setActivity] = useState<UserActivity[]>([]);
  const [loadingMore, startLoadingMore] = useTransition();

  const fetchActivityRef = useRef(fetchUserActivity);
  fetchActivityRef.current = fetchUserActivity;

  // Fetch activity on mount
  useEffect(() => {
    let cancelled = false;
    fetchActivityRef.current(user.id).then((result) => {
      if (!cancelled) setActivity(result);
    });
    return () => { cancelled = true; };
  }, [user.id]);

  // Realtime: activity_log INSERT — prepend new activity entries
  useEffect(() => {
    let channel: RealtimeChannel | null = null;

    async function subscribe() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      channel = supabase
        .channel(`admin-activity:${user.id}:${Date.now()}`)
        .on("postgres_changes", {
          event: "INSERT", schema: "public", table: "activity_log",
          filter: `user_id=eq.${user.id}`,
        }, (payload) => {
          const row = payload.new as Record<string, unknown>;
          if (row.user_id !== user.id) return;
          const newActivity: UserActivity = {
            id: row.id as string,
            created_at: row.created_at as string,
            category: row.category as string,
            action: row.action as string,
            description: (row.description as string | null) ?? null,
            target_type: (row.target_type as string | null) ?? null,
            metadata: (row.metadata as Record<string, unknown>) ?? {},
            ip_address: (row.ip_address as string | null) ?? null,
            actor_id: (row.actor_id as string | null) ?? null,
            actor_name: null,
          };
          setActivity(prev =>
            prev.some(a => a.id === newActivity.id) ? prev : [newActivity, ...prev]
          );
        })
        .subscribe((status, err) => {
          if (err) console.error("[admin-activity] Realtime error:", err);
        });
    }

    subscribe();
    return () => { if (channel) supabase.removeChannel(channel); };
  }, [user.id]);

  function handleLoadMore() {
    startLoadingMore(async () => {
      const more = await fetchUserActivity(user.id, activity.length);
      setActivity((prev) => [...prev, ...more]);
    });
  }

  const isCurrentUser = user.id === currentUserId;
  const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ") || "Unknown User";
  const initials = [user.first_name, user.last_name]
    .filter(Boolean)
    .map((n) => n![0])
    .join("")
    .toUpperCase() || "U";
  const isSuspended = user.status === "suspended";

  const provider = user.raw_app_meta_data?.provider as string | undefined;

  return (
    <div className="flex flex-col h-full">
      {/* Sticky header — name, badges, close, quick actions */}
      <div className="shrink-0 p-4 md:p-6 pb-4 space-y-4 border-b bg-background">
        <div className="flex items-start gap-4">
          <Avatar className="size-12 md:size-16">
            {user.avatar_url && <AvatarImage src={user.avatar_url} alt={fullName} />}
            <AvatarFallback className="text-sm md:text-lg">{initials}</AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-semibold truncate">{fullName}</h2>
            <p className="text-sm text-muted-foreground truncate">{user.email}</p>
            <div className="flex items-center gap-2 mt-2">
              <StatusBadge status={user.status} />
              <RoleSelect userId={user.id} currentRole={user.role} isCurrentUser={isCurrentUser} />
            </div>
          </div>
          <Button variant="ghost" size="icon" className="size-8 shrink-0" onClick={onClose}>
            <X className="size-4" />
            <span className="sr-only">Close</span>
          </Button>
        </div>

        <div className="grid grid-cols-2 md:flex md:flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => onEdit(user.id)} disabled={isCurrentUser}>
            <Pencil className="size-3 mr-1" />
            Edit
          </Button>
          {isSuspended ? (
            <Button variant="outline" size="sm" onClick={() => onUnsuspend(user.id)} disabled={isCurrentUser}>
              <ShieldOff className="size-3 mr-1" />
              Unsuspend
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => onSuspend(user.id)} disabled={isCurrentUser}>
              <Ban className="size-3 mr-1" />
              Suspend
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => onResetPassword(user.id)}>
            <KeyRound className="size-3 mr-1" />
            Reset pwd
          </Button>
          <Button variant="destructive" size="sm" onClick={() => onDelete(user.id)} disabled={isCurrentUser}>
            <Trash2 className="size-3 mr-1" />
            Delete
          </Button>
        </div>

        {user.status === "suspended" && user.suspended_reason && (
          <div className="p-3 rounded-md bg-destructive/10 text-sm">
            <p className="font-medium text-destructive">Suspension reason</p>
            <p className="text-muted-foreground mt-1">{user.suspended_reason}</p>
          </div>
        )}
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 pt-4">
        <div className="space-y-4">
          {/* Account info */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Account Info</h3>
            <div className="grid grid-cols-2 gap-y-2 text-sm">
              <span className="text-muted-foreground">User ID</span>
              <CopyableId id={user.id} />
              <span className="text-muted-foreground">Joined</span>
              <span>{new Date(user.created_at).toLocaleDateString("en-US")}</span>
              <span className="text-muted-foreground">Last seen</span>
              <RelativeTime date={user.last_seen} />
              <span className="text-muted-foreground">Email verified</span>
              <span>{user.email_confirmed_at ? "Yes" : "No"}</span>
            </div>
          </div>

          <Separator />

          {/* Auth details */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Auth Details</h3>
            <div className="grid grid-cols-2 gap-y-2 text-sm">
              <span className="text-muted-foreground">Provider</span>
              <span className="capitalize">{provider || "email"}</span>
              <span className="text-muted-foreground">Last sign-in</span>
              <RelativeTime date={user.last_sign_in_at} />
            </div>
          </div>

          <Separator />

          {/* Activity log */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Recent Activity</h3>
              {activity.length > 5 && (
                <ActivityLogDialog
                  activity={activity}
                  fullName={fullName}
                  onLoadMore={handleLoadMore}
                  loadingMore={loadingMore}
                />
              )}
            </div>
            {activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity recorded.</p>
            ) : (
              <div className="divide-y">
                {activity.slice(0, 5).map((a) => (
                  <ActivityItem key={a.id} activity={a} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
