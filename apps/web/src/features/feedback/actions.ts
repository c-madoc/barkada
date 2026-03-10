"use server";

import { revalidatePath } from "next/cache";
import { tasks } from "@trigger.dev/sdk";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { logActivity } from "@/features/activity/helpers";
import type {
  FeedbackTicket,
  FeedbackMessage,
  FeedbackAttachment,
} from "@procraft/shared";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Notify a single user using the service client (bypasses RLS admin check). */
async function notifyUser(params: {
  userId: string;
  type: string;
  title: string;
  body: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}) {
  const service = createServiceClient();
  const { error } = await service.rpc("notify_user", {
    p_user_id: params.userId,
    p_type: params.type,
    p_title: params.title,
    p_body: params.body,
    p_action_url: params.actionUrl ?? null,
    p_metadata: params.metadata ?? {},
  });
  if (error) {
    console.error("Failed to create notification:", error.message);
  }
}

/** Fetch all active admin user IDs using the service client. */
async function getAdminIds(): Promise<string[]> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("profiles")
    .select("id")
    .eq("role", "admin")
    .eq("status", "active");

  if (error || !data) {
    console.error("Failed to fetch admin users:", error?.message);
    return [];
  }
  return data.map((p) => p.id);
}

/** Upload files from FormData and insert attachment records. */
async function handleAttachments(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  ticketId: string,
  messageId: string | null,
  formData: FormData
) {
  const files = formData.getAll("files") as File[];
  if (!files || files.length === 0) return;

  for (const file of files) {
    if (!(file instanceof File) || file.size === 0) continue;

    // Generate a unique attachment id for the storage path
    const attachmentId = crypto.randomUUID();
    const storagePath = `${ticketId}/${attachmentId}/${file.name}`;

    const { error: uploadError } = await supabase.storage
      .from("feedback-attachments")
      .upload(storagePath, file, { contentType: file.type });

    if (uploadError) {
      console.error("Failed to upload attachment:", uploadError.message);
      continue;
    }

    const { error: insertError } = await supabase
      .from("feedback_attachments")
      .insert({
        id: attachmentId,
        ticket_id: ticketId,
        message_id: messageId,
        user_id: userId,
        file_name: file.name,
        file_path: storagePath,
        file_size: file.size,
        content_type: file.type,
      });

    if (insertError) {
      console.error("Failed to insert attachment record:", insertError.message);
    }
  }
}

// ---------------------------------------------------------------------------
// 1. createTicket
// ---------------------------------------------------------------------------

export async function createTicket(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const category = formData.get("category") as string;
  const priority = (formData.get("priority") as string) || "low";
  const subject = formData.get("subject") as string;
  const body = formData.get("body") as string;

  if (!category || !subject || !body) {
    return { error: "Category, subject, and body are required" };
  }

  // Check feature flag
  const { data: setting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "feedback_enabled")
    .single();

  if (setting?.value !== true) {
    return { error: "Feedback is currently disabled" };
  }

  // Insert ticket
  const { data: ticket, error } = await supabase
    .from("feedback_tickets")
    .insert({
      user_id: user.id,
      category,
      priority,
      subject,
      body,
    })
    .select("id")
    .single();

  if (error) return { error: error.message };

  // Handle file attachments
  await handleAttachments(supabase, user.id, ticket.id, null, formData);

  // Log activity
  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "feedback",
    action: "ticket_created",
    description: `Created support ticket: ${subject}`,
    targetType: "feedback_ticket",
    metadata: { ticket_id: ticket.id, category, priority },
  });

  // Notify all admins
  const adminIds = await getAdminIds();
  const notifyPromises = adminIds.map((adminId) =>
    notifyUser({
      userId: adminId,
      type: "feedback",
      title: "New support ticket",
      body: `${subject} (${category.replace("_", " ")})`,
      actionUrl: "/admin/support",
      metadata: { ticket_id: ticket.id },
    })
  );
  await Promise.all(notifyPromises);

  // Trigger urgent email if priority is urgent
  if (priority === "urgent") {
    try {
      await tasks.trigger("send-feedback-urgent-email", {
        ticketId: ticket.id,
        subject,
        category,
        userId: user.id,
      });
    } catch (triggerError) {
      console.error("Failed to trigger urgent email:", triggerError);
    }
  }

  revalidatePath("/dashboard/support");
  return { success: true, id: ticket.id };
}

// ---------------------------------------------------------------------------
// 2. addMessage
// ---------------------------------------------------------------------------

export async function addMessage(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const ticketId = formData.get("ticketId") as string;
  const body = formData.get("body") as string;

  if (!ticketId || !body) {
    return { error: "Ticket ID and message body are required" };
  }

  // Check feature flag
  const { data: msgSetting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "feedback_enabled")
    .single();

  if (msgSetting?.value === false) {
    return { error: "Feedback is currently disabled" };
  }

  // Verify user owns the ticket
  const { data: ticket, error: ticketError } = await supabase
    .from("feedback_tickets")
    .select("id, user_id, assigned_to, subject")
    .eq("id", ticketId)
    .single();

  if (ticketError || !ticket) {
    return { error: "Ticket not found" };
  }

  if (ticket.user_id !== user.id) {
    return { error: "You can only reply to your own tickets" };
  }

  // Insert message
  const { data: message, error: messageError } = await supabase
    .from("feedback_messages")
    .insert({
      ticket_id: ticketId,
      user_id: user.id,
      body,
      is_internal: false,
    })
    .select("id")
    .single();

  if (messageError) return { error: messageError.message };

  // Handle optional file attachments
  await handleAttachments(supabase, user.id, ticketId, message.id, formData);

  // Log activity
  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "feedback",
    action: "message_added",
    description: `Added message to ticket: ${ticket.subject}`,
    targetType: "feedback_ticket",
    metadata: { ticket_id: ticketId, message_id: message.id },
  });

  // Notify assigned admin, or all admins if unassigned
  const adminIdsToNotify = ticket.assigned_to
    ? [ticket.assigned_to]
    : await getAdminIds();

  const notifyPromises = adminIdsToNotify.map((adminId) =>
    notifyUser({
      userId: adminId,
      type: "feedback",
      title: "New reply on support ticket",
      body: `${ticket.subject}: ${body.slice(0, 100)}${body.length > 100 ? "..." : ""}`,
      actionUrl: "/admin/support",
      metadata: { ticket_id: ticketId },
    })
  );
  await Promise.all(notifyPromises);

  revalidatePath("/dashboard/support");
  revalidatePath(`/dashboard/support/${ticketId}`);
  revalidatePath("/admin/support");
  return { success: true };
}

// ---------------------------------------------------------------------------
// 3. getMyTickets
// ---------------------------------------------------------------------------

interface MyTicketFilters {
  status?: string;
  category?: string;
  priority?: string;
  search?: string;
  page?: number;
}

const MY_TICKETS_PAGE_SIZE = 20;

export async function getMyTickets(filters?: MyTicketFilters) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { tickets: [], totalCount: 0, page: 1 };

  const page = filters?.page ?? 1;
  const from = (page - 1) * MY_TICKETS_PAGE_SIZE;
  const to = from + MY_TICKETS_PAGE_SIZE - 1;

  let query = supabase
    .from("feedback_tickets")
    .select("*", { count: "exact" })
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (filters?.status) {
    query = query.eq("status", filters.status);
  }
  if (filters?.category) {
    query = query.eq("category", filters.category);
  }
  if (filters?.priority) {
    query = query.eq("priority", filters.priority);
  }
  if (filters?.search) {
    query = query.ilike("subject", `%${filters.search}%`);
  }

  const { data: tickets, count, error } = await query;

  if (error || !tickets) return { tickets: [], totalCount: 0, page };

  // Fetch latest non-internal message for each ticket for preview
  const ticketIds = tickets.map((t) => t.id);
  const latestMessageMap = new Map<string, string>();

  if (ticketIds.length > 0) {
    const { data: latestMessages } = await supabase
      .from("feedback_messages")
      .select("ticket_id, body, created_at")
      .in("ticket_id", ticketIds)
      .eq("is_internal", false)
      .order("created_at", { ascending: false });

    if (latestMessages) {
      for (const msg of latestMessages) {
        if (!latestMessageMap.has(msg.ticket_id)) {
          latestMessageMap.set(msg.ticket_id, msg.body);
        }
      }
    }
  }

  const enrichedTickets = tickets.map((ticket) => ({
    ...ticket,
    latest_message: latestMessageMap.get(ticket.id) ?? null,
  })) as (FeedbackTicket & { latest_message: string | null })[];

  return { tickets: enrichedTickets, totalCount: count ?? 0, page };
}

// ---------------------------------------------------------------------------
// 4. getTicketDetail
// ---------------------------------------------------------------------------

export async function getTicketDetail(ticketId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  // Query ticket (RLS handles ownership check)
  const { data: ticket, error: ticketError } = await supabase
    .from("feedback_tickets")
    .select("*")
    .eq("id", ticketId)
    .single();

  if (ticketError || !ticket) {
    return { error: "Ticket not found" };
  }

  // Query messages (RLS filters out internal messages for non-admins)
  const { data: messages } = await supabase
    .from("feedback_messages")
    .select("*")
    .eq("ticket_id", ticketId)
    .order("created_at", { ascending: true });

  // Query attachments
  const { data: attachments } = await supabase
    .from("feedback_attachments")
    .select("*")
    .eq("ticket_id", ticketId)
    .order("created_at", { ascending: true });

  return {
    ticket: ticket as FeedbackTicket,
    messages: (messages ?? []) as FeedbackMessage[],
    attachments: (attachments ?? []) as FeedbackAttachment[],
  };
}

// ---------------------------------------------------------------------------
// 5. reopenTicket
// ---------------------------------------------------------------------------

export async function reopenTicket(ticketId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  // Check feature flag
  const { data: reopenSetting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "feedback_enabled")
    .single();

  if (reopenSetting?.value === false) {
    return { error: "Feedback is currently disabled" };
  }

  // Verify ownership and status
  const { data: ticket, error: ticketError } = await supabase
    .from("feedback_tickets")
    .select("id, user_id, status, assigned_to, subject")
    .eq("id", ticketId)
    .single();

  if (ticketError || !ticket) {
    return { error: "Ticket not found" };
  }

  if (ticket.user_id !== user.id) {
    return { error: "You can only reopen your own tickets" };
  }

  if (ticket.status !== "resolved") {
    return { error: "Only resolved tickets can be reopened" };
  }

  // Update status
  const { error: updateError } = await supabase
    .from("feedback_tickets")
    .update({ status: "open", resolved_at: null })
    .eq("id", ticketId);

  if (updateError) return { error: updateError.message };

  // Log activity
  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "feedback",
    action: "ticket_reopened",
    description: `Reopened support ticket: ${ticket.subject}`,
    targetType: "feedback_ticket",
    metadata: { ticket_id: ticketId },
  });

  // Notify assigned admin, or all admins if unassigned
  const adminIdsToNotify = ticket.assigned_to
    ? [ticket.assigned_to]
    : await getAdminIds();

  const notifyPromises = adminIdsToNotify.map((adminId) =>
    notifyUser({
      userId: adminId,
      type: "feedback",
      title: "Support ticket reopened",
      body: `${ticket.subject}`,
      actionUrl: "/admin/support",
      metadata: { ticket_id: ticketId },
    })
  );
  await Promise.all(notifyPromises);

  revalidatePath("/dashboard/support");
  revalidatePath(`/dashboard/support/${ticketId}`);
  revalidatePath("/admin/support");
  return { success: true };
}
