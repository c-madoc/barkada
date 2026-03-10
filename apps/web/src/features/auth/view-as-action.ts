"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getUserRole } from "./roles";
import { isAdmin } from "./role-utils";

export async function toggleViewAs(): Promise<void> {
  const realRole = await getUserRole();
  if (!isAdmin(realRole)) return;

  const cookieStore = await cookies();
  const current = cookieStore.get("view-as-role")?.value;

  if (current === "user") {
    cookieStore.delete("view-as-role");
  } else {
    cookieStore.set("view-as-role", "user", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24, // 24 hours
    });
  }

  revalidatePath("/", "layout");
}
