import { cache } from "react";
import { cookies } from "next/headers";
import { getUserRole } from "./roles";
import { isAdmin } from "./role-utils";

const VIEW_AS_COOKIE = "view-as-role";

export async function getViewAsRole(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(VIEW_AS_COOKIE)?.value ?? null;
}

export const getEffectiveRole = cache(async (): Promise<string> => {
  const realRole = await getUserRole();
  const viewAs = await getViewAsRole();
  return !isAdmin(realRole) ? realRole : (viewAs ?? realRole);
});
