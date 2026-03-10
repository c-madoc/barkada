/**
 * Shared type definitions.
 * Add Supabase generated types and shared interfaces here
 * when both web and mobile apps need them.
 */

export type NotificationType = "admin" | "feedback" | "security" | "social" | "system";

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  action_url: string | null;
  is_read: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PushToken {
  id: string;
  user_id: string;
  expo_push_token: string;
  device_name: string | null;
  created_at: string;
}

export type InviteStatus = "pending" | "accepted" | "expired" | "revoked";

export interface Invite {
  id: string;
  token: string;
  invited_by: string;
  email: string;
  first_name?: string | null;
  last_name?: string | null;
  role: string;
  status: InviteStatus;
  accepted_by: string | null;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
  // Joined fields (from queries)
  inviter_name?: string;
  accepted_by_name?: string;
}

// Changelog
export type ChangelogItemType = "new_feature" | "improvement" | "bug_fix" | "deprecated";
export type ChangelogStatus = "draft" | "published";

export interface ChangelogVersion {
  id: string;
  version: string;
  date: string;
  tag: string | null;
  status: ChangelogStatus;
  published_at: string | null;
  author_id: string;
  created_at: string;
  updated_at: string;
}

export interface ChangelogItem {
  id: string;
  version_id: string;
  type: ChangelogItemType;
  title: string;
  description: string;
  sort_order: number;
  created_at: string;
}

// Announcements
export type AnnouncementCategory = "general" | "maintenance" | "community" | "event";
export type AnnouncementStatus = "draft" | "published";

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory | null;
  image_url: string | null;
  status: AnnouncementStatus;
  published_at: string | null;
  author_id: string;
  created_at: string;
  updated_at: string;
}

// Feedback & Support
export type FeedbackCategory = "bug_report" | "feature_request" | "question" | "account_issue";
export type FeedbackPriority = "low" | "medium" | "high" | "urgent";
export type FeedbackStatus = "open" | "in_progress" | "resolved" | "closed";

export interface FeedbackTicket {
  id: string;
  user_id: string;
  assigned_to: string | null;
  category: FeedbackCategory;
  priority: FeedbackPriority;
  status: FeedbackStatus;
  subject: string;
  body: string;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  closed_at: string | null;
}

export interface FeedbackMessage {
  id: string;
  ticket_id: string;
  user_id: string;
  body: string;
  is_internal: boolean;
  created_at: string;
}

export interface FeedbackAttachment {
  id: string;
  ticket_id: string;
  message_id: string | null;
  user_id: string;
  file_name: string;
  file_path: string;
  file_size: number;
  content_type: string;
  created_at: string;
}

// MFA / Two-Factor Authentication
export type MfaFactorStatus = "verified" | "unverified";

export interface MfaRecoveryCode {
  id: string;
  used_at: string | null;
  created_at: string;
}

// Waitlist
export type WaitlistStatus = "pending" | "approved" | "rejected";

export type WaitlistEntry = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  status: WaitlistStatus;
  token: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
};

// Blog
export type BlogCategory = "general" | "product" | "technical" | "community";
export type BlogStatus = "draft" | "published";
export type BlogAuthorDisplay = "profile" | "custom" | "hidden";

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  body: string | null;
  excerpt: string | null;
  cover_image_url: string | null;
  category: BlogCategory;
  status: BlogStatus;
  meta_title: string | null;
  meta_description: string | null;
  author_id: string;
  author_display: BlogAuthorDisplay;
  author_display_name: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}
