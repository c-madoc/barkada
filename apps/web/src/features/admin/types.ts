export interface AdminUser {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  avatar_url: string | null;
  role: string;
  status: string; // 'active' | 'inactive' | 'suspended'
  suspended_reason: string | null;
  last_seen: string | null;
  created_at: string;
  email_confirmed_at: string | null;
  last_sign_in_at: string | null;
  raw_app_meta_data: Record<string, unknown> | null;
  total_count: number;
}

export interface AdminUserDetail {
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
}

export interface UserActivity {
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
}

export interface UserSearchParams {
  q?: string;
  role?: string;
  status?: string;
  joined?: string; // 'all' | '7d' | '30d' | '90d' | 'custom'
  joined_after?: string;
  joined_before?: string;
  sort?: string; // 'name' | 'email' | 'role' | 'status' | 'last_seen' | 'created_at'
  order?: string; // 'asc' | 'desc'
  page?: string;
  per_page?: string;
}

export interface PaginationInfo {
  page: number;
  perPage: number;
  totalCount: number;
  totalPages: number;
}
