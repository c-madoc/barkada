import { getAppSettings } from "@/features/admin/queries";
import { FeatureSettingsContainer } from "@/features/admin/components/feature-settings-container";

export default async function AdminFeaturesPage() {
  const settings = await getAppSettings([
    "allow_signups",
    "enable_notifications",
    "enable_avatars",
    "require_email_verification",
    "enable_cookie_consent",
    "enable_onboarding",
    "feedback_enabled",
    "blog_enabled",
    "invites_enabled",
    "invite_expiry_days",
    "invite_limit_count",
    "invite_limit_period_days",
  ]);

  return (
    <FeatureSettingsContainer
      featureSettings={{
        allow_signups: settings.allow_signups as boolean,
        enable_notifications: settings.enable_notifications as boolean,
        enable_avatars: settings.enable_avatars as boolean,
        require_email_verification:
          settings.require_email_verification as boolean,
        enable_cookie_consent: settings.enable_cookie_consent as boolean,
        enable_onboarding: settings.enable_onboarding as boolean,
        feedback_enabled: settings.feedback_enabled as boolean,
        blog_enabled: settings.blog_enabled as boolean,
      }}
      allSettings={settings}
    />
  );
}
