import { getEffectiveRole } from "@/features/auth/view-as";
import { isAdmin } from "@/features/auth/roles";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AdminGuard } from "./admin-guard";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const effectiveRole = await getEffectiveRole();

  if (!isAdmin(effectiveRole)) {
    redirect("/dashboard");
  }

  return (
    <>
      <AdminGuard userId={user?.id ?? ""} />
      {children}
    </>
  );
}
