"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requireAdmin } from "@/features/auth/roles";
import { revalidatePath } from "next/cache";
import type { UserRole } from "@/features/auth/roles";
import { APP_SETTINGS_DEFAULTS } from "./settings-defaults";
import { logActivity } from "@/features/activity/helpers";

export async function updateUserRole(userId: string, role: UserRole) {
  if (role !== "admin" && role !== "user") {
    return { error: "Invalid role" };
  }

  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user?.id === userId && role !== "admin") {
    return { error: "You cannot remove your own admin role" };
  }

  const { data: currentProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();

  const { error } = await supabase
    .from("profiles")
    .update({ role })
    .eq("id", userId);

  if (error) {
    return { error: error.message };
  }

  const oldRole = currentProfile?.role ?? "unknown";
  await logActivity(supabase, {
    userId,
    actorId: user!.id,
    category: "admin",
    action: "role_changed",
    description: `Role changed from ${oldRole} to ${role}`,
    targetType: "user",
    metadata: { old_role: oldRole, new_role: role },
  });

  revalidatePath("/admin/users");
  return { error: null };
}

export async function updateAppSettings(
  settings: Record<string, unknown>
): Promise<{ error: string | null }> {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  // Validate keys exist in defaults
  const validKeys = Object.keys(APP_SETTINGS_DEFAULTS);
  const entries = Object.entries(settings).filter(([key]) =>
    validKeys.includes(key)
  );

  if (entries.length === 0) {
    return { error: "No valid settings provided" };
  }

  // Batch upsert settings
  const { error } = await supabase.from("app_settings").upsert(
    entries.map(([key, value]) => ({
      key,
      value,
      updated_by: user.id,
    })),
    { onConflict: "key" }
  );

  if (error) {
    return { error: "Failed to update settings" };
  }

  for (const [key, value] of entries) {
    await logActivity(supabase, {
      userId: user.id,
      actorId: user.id,
      category: "settings",
      action: "setting_updated",
      description: `Setting "${key}" changed to ${typeof value === "string" ? value : JSON.stringify(value)}`,
      targetType: "setting",
      metadata: { key, value },
    });
  }

  revalidatePath("/admin/settings", "layout");
  return { error: null };
}

export async function suspendUser(userId: string, reason?: string) {
  await requireAdmin();
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (user?.id === userId) {
    return { error: "You cannot suspend yourself" };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ status: "suspended", suspended_reason: reason || null })
    .eq("id", userId);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId,
    actorId: user!.id,
    category: "admin",
    action: "suspended",
    description: `User suspended${reason ? ": " + reason : ""}`,
    targetType: "user",
    metadata: { reason: reason || null },
  });

  revalidatePath("/admin/users");
  return { error: null };
}

export async function unsuspendUser(userId: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { error } = await supabase
    .from("profiles")
    .update({ status: "active", suspended_reason: null })
    .eq("id", userId);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId,
    actorId: user!.id,
    category: "admin",
    action: "unsuspended",
    description: "User unsuspended",
    targetType: "user",
  });

  revalidatePath("/admin/users");
  return { error: null };
}

export async function deleteUser(userId: string) {
  await requireAdmin();
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (user?.id === userId) {
    return { error: "You cannot delete yourself" };
  }

  // Capture target user info before deletion
  const { data: targetProfile } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", userId)
    .single();
  const targetName = [targetProfile?.first_name, targetProfile?.last_name]
    .filter(Boolean).join(" ") || "Unknown";

  // Log to admin's timeline (target user records will be cascade-deleted)
  await logActivity(supabase, {
    userId: user!.id,
    actorId: user!.id,
    category: "admin",
    action: "deleted",
    description: `Deleted user ${targetName}`,
    targetType: "user",
    metadata: { deleted_user_id: userId, deleted_user_name: targetName },
  });

  // Use service role client to delete from auth.users (cascades to profiles)
  const serviceClient = createServiceClient();
  const { error } = await serviceClient.auth.admin.deleteUser(userId);

  if (error) return { error: error.message };

  revalidatePath("/admin/users");
  return { error: null };
}

export async function resetUserPassword(userId: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Get user email first
  const serviceClient = createServiceClient();
  const { data: userData, error: fetchError } = await serviceClient.auth.admin.getUserById(userId);

  if (fetchError || !userData.user?.email) {
    return { error: "Could not find user email" };
  }

  // Use the regular client to send the reset email (respects email templates)
  const { error } = await supabase.auth.resetPasswordForEmail(userData.user.email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/reset-password`,
  });

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId,
    actorId: user!.id,
    category: "admin",
    action: "password_reset",
    description: "Password reset sent by admin",
    targetType: "user",
  });

  return { error: null };
}

export async function updateUserProfile(userId: string, formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const firstName = formData.get("first_name") as string;
  const lastName = formData.get("last_name") as string;
  const avatarFile = formData.get("avatar") as File | null;
  const removeAvatar = formData.get("remove_avatar") === "true";

  const updateData: Record<string, string | null> = {
    first_name: firstName,
    last_name: lastName,
  };

  const changes: string[] = [];

  // Handle avatar removal
  if (removeAvatar) {
    // Delete existing avatar files
    const { data: existingFiles } = await supabase.storage
      .from("avatars")
      .list(userId);

    if (existingFiles && existingFiles.length > 0) {
      const filesToDelete = existingFiles.map((f) => `${userId}/${f.name}`);
      await supabase.storage.from("avatars").remove(filesToDelete);
    }

    updateData.avatar_url = null;
    changes.push("avatar removed");
  }
  // Handle avatar upload
  else if (avatarFile && avatarFile.size > 0) {
    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
    if (!allowedTypes.includes(avatarFile.type)) {
      return { error: "Avatar must be a PNG, JPEG, or WebP image" };
    }

    if (avatarFile.size > 2 * 1024 * 1024) {
      return { error: "Avatar must be less than 2MB" };
    }

    const extMap: Record<string, string> = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
    };
    const ext = extMap[avatarFile.type] || "jpg";
    const filePath = `${userId}/avatar.${ext}`;

    // Delete existing avatar files for this user (clean up old extensions)
    const { data: existingFiles } = await supabase.storage
      .from("avatars")
      .list(userId);

    if (existingFiles && existingFiles.length > 0) {
      const filesToDelete = existingFiles.map((f) => `${userId}/${f.name}`);
      await supabase.storage.from("avatars").remove(filesToDelete);
    }

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, avatarFile, { upsert: true, contentType: avatarFile.type });

    if (uploadError) {
      return { error: "Failed to upload avatar" };
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("avatars").getPublicUrl(filePath);

    updateData.avatar_url = `${publicUrl}?t=${Date.now()}`;
    changes.push("avatar");
  }

  // Track name changes
  if (firstName !== undefined) changes.push("first name");
  if (lastName !== undefined) changes.push("last name");

  const { error } = await supabase
    .from("profiles")
    .update(updateData)
    .eq("id", userId);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId,
    actorId: user.id,
    category: "admin",
    action: "profile_edited",
    description: `Updated ${changes.join(", ")}`,
    targetType: "user",
    metadata: updateData,
  });

  revalidatePath("/admin/users");
  return { error: null };
}
