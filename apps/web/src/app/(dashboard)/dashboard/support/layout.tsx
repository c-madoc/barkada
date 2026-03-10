import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function SupportLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const { data: setting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "feedback_enabled")
    .single();

  if (setting?.value === false) redirect("/dashboard");

  return <>{children}</>;
}
