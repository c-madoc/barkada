import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { isAdmin } from "./role-utils";

export type { UserRole } from "./role-utils";
export { isAdmin } from "./role-utils";

/**
 * Get the authenticated user's role from the profiles table.
 * Wrapped with React cache() so multiple calls within the same request
 * (e.g. admin layout + page component) share one result and avoid
 * redundant getUser() API calls + profile queries.
 */
export const getUserRole = cache(
  async (): Promise<import("./role-utils").UserRole> => {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return "user";
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    return (profile?.role as import("./role-utils").UserRole) ?? "user";
  }
);

export async function requireAdmin(): Promise<void> {
  const role = await getUserRole();
  if (!isAdmin(role)) {
    redirect("/dashboard");
  }
}
