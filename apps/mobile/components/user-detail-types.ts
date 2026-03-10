// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type AdminUserDetail = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  avatar_url: string | null;
  role: string;
  status: string;
  suspended_reason: string | null;
  last_seen: string | null;
  created_at: string;
  updated_at: string;
  email_confirmed_at: string | null;
  last_sign_in_at: string | null;
  raw_app_meta_data: Record<string, unknown> | null;
  raw_user_meta_data: Record<string, unknown> | null;
};

export type UserActivity = {
  id: string;
  created_at: string;
  category: string;
  action: string;
  description: string | null;
  target_type: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  actor_id: string | null;
  actor_name: string | null;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function relativeTime(dateStr: string | null): string {
  if (!dateStr) return "Never";
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = now - then;
  if (diff < 0) return "Just now";
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

type FeatherIconName =
  | "log-in"
  | "shield"
  | "user"
  | "settings"
  | "activity";

export function getCategoryIcon(category: string): FeatherIconName {
  switch (category) {
    case "auth":
      return "log-in";
    case "admin":
      return "shield";
    case "profile":
      return "user";
    case "settings":
      return "settings";
    default:
      return "activity";
  }
}

export function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
