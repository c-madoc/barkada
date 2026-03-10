"use server";

import { createServiceClient } from "@/lib/supabase/service";

export async function joinWaitlist(formData: FormData) {
  const email = (formData.get("email") as string)?.trim().toLowerCase();
  const firstName = (formData.get("first_name") as string)?.trim();
  const lastName = (formData.get("last_name") as string)?.trim();

  if (!email || !firstName || !lastName) {
    return { error: "All fields are required." };
  }

  // Use service client to bypass RLS for the insert and duplicate check
  const supabase = createServiceClient();

  // Check for duplicate
  const { data: existing } = await supabase
    .from("waitlist")
    .select("id, status")
    .ilike("email", email)
    .maybeSingle();

  if (existing) {
    if (existing.status === "approved") {
      return {
        error:
          "You've already been approved! Check your email for the signup link.",
      };
    }
    if (existing.status === "pending") {
      return {
        error:
          "You're already on the waitlist. We'll notify you when a spot opens up!",
      };
    }
    // If rejected, allow re-joining — update existing row
    const { error: updateError } = await supabase
      .from("waitlist")
      .update({
        first_name: firstName,
        last_name: lastName,
        status: "pending",
        token: null,
        approved_by: null,
        approved_at: null,
      })
      .eq("id", existing.id);

    if (updateError) {
      console.error("Failed to rejoin waitlist:", updateError.message);
      return { error: "Something went wrong. Please try again." };
    }

    return { success: true };
  }

  const { error } = await supabase.from("waitlist").insert({
    email,
    first_name: firstName,
    last_name: lastName,
  });

  if (error) {
    console.error("Failed to join waitlist:", error.message);
    return { error: "Something went wrong. Please try again." };
  }

  return { success: true };
}
