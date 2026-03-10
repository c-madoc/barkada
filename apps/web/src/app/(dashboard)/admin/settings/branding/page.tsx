import { getAppSettings } from "@/features/admin/queries";
import { BrandingSettingsForm } from "@/features/admin/components/branding-settings-form";

export default async function AdminBrandingPage() {
  const settings = await getAppSettings([
    "logo_url",
    "primary_color",
    "footer_text",
  ]);

  return (
    <BrandingSettingsForm
      settings={{
        logo_url: settings.logo_url as string,
        primary_color: settings.primary_color as string,
        footer_text: settings.footer_text as string,
      }}
    />
  );
}
