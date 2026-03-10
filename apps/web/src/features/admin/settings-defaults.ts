import { APP_NAME } from "@/lib/config";

export const APP_SETTINGS_DEFAULTS: Record<string, unknown> = {
  // General
  app_name: APP_NAME,
  app_tagline: "",
  default_user_role: "user",
  maintenance_mode: false,
  // Branding
  logo_url: "",
  primary_color: "",
  footer_text: "",
  // Features
  allow_signups: true,
  enable_notifications: true,
  enable_avatars: true,
  require_email_verification: true,
  enable_cookie_consent: false,
  enable_onboarding: true,
  feedback_enabled: true,
  blog_enabled: true,
  // Invites
  invites_enabled: true,
  invite_expiry_days: 7,
  invite_limit_count: 10,
  invite_limit_period_days: 30,
};
