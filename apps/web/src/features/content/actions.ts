"use server";

import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/roles";
import { revalidatePath } from "next/cache";
import { CONTENT_SLUGS } from "./content-pages";

export async function updateContentPage(
  slug: string,
  content: string
): Promise<{ error: string | null }> {
  await requireAdmin();

  if (!CONTENT_SLUGS.includes(slug)) {
    return { error: "Invalid content page" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const { error } = await supabase
    .from("content_pages")
    .update({
      content,
      updated_by: user.id,
    })
    .eq("slug", slug);

  if (error) {
    return { error: "Failed to update content" };
  }

  // Insert a new version
  const { data: maxRow } = await supabase
    .from("content_page_versions")
    .select("version_number")
    .eq("slug", slug)
    .order("version_number", { ascending: false })
    .limit(1)
    .single();

  const nextVersion = (maxRow?.version_number ?? 0) + 1;

  await supabase.from("content_page_versions").insert({
    slug,
    version_number: nextVersion,
    name: `v${nextVersion}`,
    content,
    created_by: user.id,
  });

  revalidatePath(`/${slug}`);
  revalidatePath("/admin/settings/content");
  return { error: null };
}

export async function restoreContentVersion(
  versionId: string
): Promise<{ error: string | null }> {
  await requireAdmin();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  // Fetch the version to restore
  const { data: version, error: fetchError } = await supabase
    .from("content_page_versions")
    .select("*")
    .eq("id", versionId)
    .single();

  if (fetchError || !version) {
    return { error: "Version not found" };
  }

  // Update the content page with the version's content
  const { error: updateError } = await supabase
    .from("content_pages")
    .update({
      content: version.content,
      updated_by: user.id,
    })
    .eq("slug", version.slug);

  if (updateError) {
    return { error: "Failed to restore version" };
  }

  // Create a new version entry for the restore
  const { data: maxRow } = await supabase
    .from("content_page_versions")
    .select("version_number")
    .eq("slug", version.slug)
    .order("version_number", { ascending: false })
    .limit(1)
    .single();

  const nextVersion = (maxRow?.version_number ?? 0) + 1;

  await supabase.from("content_page_versions").insert({
    slug: version.slug,
    version_number: nextVersion,
    name: `Restored from v${version.version_number}`,
    content: version.content,
    created_by: user.id,
  });

  revalidatePath(`/${version.slug}`);
  revalidatePath("/admin/settings/content");
  return { error: null };
}

export async function renameContentVersion(
  versionId: string,
  name: string
): Promise<{ error: string | null }> {
  await requireAdmin();

  if (!name.trim()) {
    return { error: "Name cannot be empty" };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("content_page_versions")
    .update({ name: name.trim() })
    .eq("id", versionId);

  if (error) {
    return { error: "Failed to rename version" };
  }

  revalidatePath("/admin/settings/content");
  return { error: null };
}

export async function deleteContentVersion(
  versionId: string
): Promise<{ error: string | null }> {
  await requireAdmin();

  const supabase = await createClient();

  const { error } = await supabase
    .from("content_page_versions")
    .delete()
    .eq("id", versionId);

  if (error) {
    return { error: "Failed to delete version" };
  }

  revalidatePath("/admin/settings/content");
  return { error: null };
}
