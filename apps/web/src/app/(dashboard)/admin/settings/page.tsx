import { getAppSettings } from "@/features/admin/queries";
import { GeneralSettingsForm } from "@/features/admin/components/general-settings-form";

export default async function AdminSettingsPage() {
  const settings = await getAppSettings([
    "app_name",
    "app_tagline",
    "default_user_role",
    "maintenance_mode",
  ]);

  return (
    <GeneralSettingsForm
      settings={{
        app_name: settings.app_name as string,
        app_tagline: settings.app_tagline as string,
        default_user_role: settings.default_user_role as string,
        maintenance_mode: settings.maintenance_mode as boolean,
      }}
    />
  );
}
