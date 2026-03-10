"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { logActivity } from "@/features/activity/helpers";

export async function updateProfile(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  // Fetch current profile for change detection
  const { data: currentProfile } = await supabase
    .from("profiles")
    .select("first_name, last_name, avatar_url")
    .eq("id", user.id)
    .single();

  const firstName = formData.get("first_name") as string;
  const lastName = formData.get("last_name") as string;
  const avatarFile = formData.get("avatar") as File | null;

  let avatarUrl: string | undefined;

  // Handle avatar upload if a file was provided
  if (avatarFile && avatarFile.size > 0) {
    // Validate file type
    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
    if (!allowedTypes.includes(avatarFile.type)) {
      return { error: "Avatar must be a PNG, JPEG, or WebP image" };
    }

    // Validate file size (2MB)
    if (avatarFile.size > 2 * 1024 * 1024) {
      return { error: "Avatar must be less than 2MB" };
    }

    const extMap: Record<string, string> = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
    };
    const ext = extMap[avatarFile.type] || "jpg";
    const filePath = `${user.id}/avatar.${ext}`;

    // Delete existing avatar files for this user (clean up old extensions)
    const { data: existingFiles } = await supabase.storage
      .from("avatars")
      .list(user.id);

    if (existingFiles && existingFiles.length > 0) {
      const filesToDelete = existingFiles.map((f) => `${user.id}/${f.name}`);
      await supabase.storage.from("avatars").remove(filesToDelete);
    }

    // Upload new avatar
    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, avatarFile, { upsert: true, contentType: avatarFile.type });

    if (uploadError) {
      return { error: "Failed to upload avatar" };
    }

    // Get public URL
    const {
      data: { publicUrl },
    } = supabase.storage.from("avatars").getPublicUrl(filePath);

    avatarUrl = `${publicUrl}?t=${Date.now()}`;
  }

  // Update profile
  const updateData: Record<string, string> = {
    first_name: firstName,
    last_name: lastName,
  };

  if (avatarUrl !== undefined) {
    updateData.avatar_url = avatarUrl;
  }

  const { error } = await supabase
    .from("profiles")
    .update(updateData)
    .eq("id", user.id);

  if (error) {
    return { error: "Failed to update profile" };
  }

  // Log profile changes
  if (currentProfile) {
    const nameChanged =
      currentProfile.first_name !== firstName ||
      currentProfile.last_name !== lastName;

    if (nameChanged) {
      const oldName = [currentProfile.first_name, currentProfile.last_name].filter(Boolean).join(" ") || "Unknown";
      const newName = [firstName, lastName].filter(Boolean).join(" ") || "Unknown";
      await logActivity(supabase, {
        userId: user.id,
        actorId: user.id,
        category: "profile",
        action: "name_changed",
        description: `Name changed from ${oldName} to ${newName}`,
        targetType: "profile",
        metadata: {
          old_first_name: currentProfile.first_name,
          old_last_name: currentProfile.last_name,
          new_first_name: firstName,
          new_last_name: lastName,
        },
      });
    }

    if (avatarUrl !== undefined) {
      await logActivity(supabase, {
        userId: user.id,
        actorId: user.id,
        category: "profile",
        action: "avatar_changed",
        description: "Avatar updated",
        targetType: "profile",
      });
    }
  }

  revalidatePath("/settings", "layout");
  return { success: true };
}

export async function updatePassword(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirm_password") as string;

  if (!password || password.length < 8) {
    return { error: "Password must be at least 8 characters" };
  }

  if (password !== confirmPassword) {
    return { error: "Passwords do not match" };
  }

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}

export async function updateNotificationPreferences(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const preferences = {
    product_updates: formData.get("product_updates") === "true",
    marketing: formData.get("marketing") === "true",
    security_alerts: true, // Always on
  };

  const { error } = await supabase
    .from("profiles")
    .update({ notification_preferences: preferences })
    .eq("id", user.id);

  if (error) {
    return { error: "Failed to update notification preferences" };
  }

  revalidatePath("/settings/notifications", "layout");
  return { success: true };
}

export async function deleteAccount() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  // Check if user is the sole admin
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role === "admin") {
    const { count } = await supabase
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "admin");

    if (count !== null && count <= 1) {
      return {
        error:
          "You are the only admin. Assign another admin before deleting your account.",
      };
    }
  }

  // Delete auth user via admin API (cascades to profiles)
  const serviceClient = createServiceClient();
  const { error } = await serviceClient.auth.admin.deleteUser(user.id);

  if (error) {
    return { error: "Failed to delete account" };
  }

  // Sign out and redirect
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}
