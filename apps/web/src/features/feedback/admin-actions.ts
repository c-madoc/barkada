"use server";

import { revalidatePath } from "next/cache";
import { tasks } from "@trigger.dev/sdk";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requireAdmin } from "@/features/auth/roles";
import { logActivity } from "@/features/activity/helpers";
import type {
  FeedbackTicket,
  FeedbackMessage,
  FeedbackAttachment,
  FeedbackStatus,
  FeedbackPriority,
} from "@procraft/shared";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PAGE_SIZE = 20;
const VALID_STATUSES: FeedbackStatus[] = [
  "open",
  "in_progress",
  "resolved",
  "closed",
];
const VALID_PRIORITIES: FeedbackPriority[] = [
  "low",
  "medium",
  "high",
  "urgent",
];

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
      console.error(
        "Failed to insert attachment record:",
        insertError.message
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 1. getAllTickets
// ---------------------------------------------------------------------------

interface TicketFilters {
  status?: string;
  category?: string;
  priority?: string;
  assignedTo?: string;
  search?: string;
  page?: number;
}

interface TicketWithProfiles extends FeedbackTicket {
  submitter_first_name: string | null;
  submitter_last_name: string | null;
  assignee_first_name: string | null;
  assignee_last_name: string | null;
}

export async function getAllTickets(filters?: TicketFilters) {
  await requireAdmin();
  const supabase = await createClient();

  const page = filters?.page ?? 1;
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  // Build query — join submitter and assignee profiles
  let query = supabase
    .from("feedback_tickets")
    .select(
      `
      *,
      submitter:profiles!feedback_tickets_user_id_fkey(first_name, last_name),
      assignee:profiles!feedback_tickets_assigned_to_fkey(first_name, last_name)
    `,
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  // Apply filters
  if (filters?.status) {
    query = query.eq("status", filters.status);
  }
  if (filters?.category) {
    query = query.eq("category", filters.category);
  }
  if (filters?.priority) {
    query = query.eq("priority", filters.priority);
  }
  if (filters?.assignedTo) {
    query = query.eq("assigned_to", filters.assignedTo);
  }
  if (filters?.search) {
    query = query.ilike("subject", `%${filters.search}%`);
  }

  const { data, count, error } = await query;

  if (error) {
    console.error("Failed to fetch tickets:", error.message);
    return { tickets: [], totalCount: 0, page };
  }

  // Flatten the joined profile data
  const tickets: TicketWithProfiles[] = (data ?? []).map((row: any) => ({
    id: row.id,
    user_id: row.user_id,
    assigned_to: row.assigned_to,
    category: row.category,
    priority: row.priority,
    status: row.status,
    subject: row.subject,
    body: row.body,
    created_at: row.created_at,
    updated_at: row.updated_at,
    resolved_at: row.resolved_at,
    closed_at: row.closed_at,
    submitter_first_name: row.submitter?.first_name ?? null,
    submitter_last_name: row.submitter?.last_name ?? null,
    assignee_first_name: row.assignee?.first_name ?? null,
    assignee_last_name: row.assignee?.last_name ?? null,
  }));

  return { tickets, totalCount: count ?? 0, page };
}

// ---------------------------------------------------------------------------
// 2. getAdminTicketDetail
// ---------------------------------------------------------------------------

interface AdminTicketDetail {
  ticket: FeedbackTicket & {
    submitter_first_name: string | null;
    submitter_last_name: string | null;
    submitter_email: string | null;
  };
  messages: (FeedbackMessage & {
    author_first_name: string | null;
    author_last_name: string | null;
    author_role: string | null;
  })[];
  attachments: FeedbackAttachment[];
}

export async function getAdminTicketDetail(
  ticketId: string
): Promise<AdminTicketDetail | { error: string }> {
  await requireAdmin();
  const supabase = await createClient();

  // Query ticket with submitter profile
  const { data: ticketRow, error: ticketError } = await supabase
    .from("feedback_tickets")
    .select(
      `
      *,
      submitter:profiles!feedback_tickets_user_id_fkey(first_name, last_name)
    `
    )
    .eq("id", ticketId)
    .single();

  if (ticketError || !ticketRow) {
    return { error: "Ticket not found" };
  }

  // Fetch submitter email from auth.users (not stored in profiles)
  const service = createServiceClient();
  const { data: authUser } = await service.auth.admin.getUserById(
    ticketRow.user_id
  );

  const submitter = (ticketRow as any).submitter;
  const ticket = {
    id: ticketRow.id,
    user_id: ticketRow.user_id,
    assigned_to: ticketRow.assigned_to,
    category: ticketRow.category,
    priority: ticketRow.priority,
    status: ticketRow.status,
    subject: ticketRow.subject,
    body: ticketRow.body,
    created_at: ticketRow.created_at,
    updated_at: ticketRow.updated_at,
    resolved_at: ticketRow.resolved_at,
    closed_at: ticketRow.closed_at,
    submitter_first_name: submitter?.first_name ?? null,
    submitter_last_name: submitter?.last_name ?? null,
    submitter_email: authUser?.user?.email ?? null,
  };

  // Query ALL messages including internal notes (admin RLS allows this)
  const { data: messageRows } = await supabase
    .from("feedback_messages")
    .select(
      `
      *,
      author:profiles!feedback_messages_user_id_fkey(first_name, last_name, role)
    `
    )
    .eq("ticket_id", ticketId)
    .order("created_at", { ascending: true });

  const messages = (messageRows ?? []).map((row: any) => ({
    id: row.id,
    ticket_id: row.ticket_id,
    user_id: row.user_id,
    body: row.body,
    is_internal: row.is_internal,
    created_at: row.created_at,
    author_first_name: row.author?.first_name ?? null,
    author_last_name: row.author?.last_name ?? null,
    author_role: row.author?.role ?? null,
  }));

  // Query attachments
  const { data: attachments } = await supabase
    .from("feedback_attachments")
    .select("*")
    .eq("ticket_id", ticketId)
    .order("created_at", { ascending: true });

  return {
    ticket,
    messages,
    attachments: (attachments ?? []) as FeedbackAttachment[],
  };
}

// ---------------------------------------------------------------------------
// 3. addAdminMessage
// ---------------------------------------------------------------------------

export async function addAdminMessage(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const ticketId = formData.get("ticketId") as string;
  const body = formData.get("body") as string;
  const isInternal = formData.get("isInternal") === "true";

  if (!ticketId || !body) {
    return { error: "Ticket ID and message body are required" };
  }

  // Fetch ticket for context (subject, owner)
  const { data: ticket, error: ticketError } = await supabase
    .from("feedback_tickets")
    .select("id, user_id, subject")
    .eq("id", ticketId)
    .single();

  if (ticketError || !ticket) {
    return { error: "Ticket not found" };
  }

  // Insert message
  const { data: message, error: messageError } = await supabase
    .from("feedback_messages")
    .insert({
      ticket_id: ticketId,
      user_id: user.id,
      body,
      is_internal: isInternal,
    })
    .select("id")
    .single();

  if (messageError) return { error: messageError.message };

  // Handle optional file attachments
  await handleAttachments(supabase, user.id, ticketId, message.id, formData);

  // Log activity
  await logActivity(supabase, {
    userId: ticket.user_id,
    actorId: user.id,
    category: "feedback",
    action: isInternal ? "internal_note_added" : "admin_reply_added",
    description: isInternal
      ? `Added internal note to ticket: ${ticket.subject}`
      : `Replied to ticket: ${ticket.subject}`,
    targetType: "feedback_ticket",
    metadata: {
      ticket_id: ticketId,
      message_id: message.id,
      is_internal: isInternal,
    },
  });

  // If public reply (not internal), notify the ticket owner and send email
  if (!isInternal) {
    await notifyUser({
      userId: ticket.user_id,
      type: "feedback",
      title: "New reply on your support ticket",
      body: `${ticket.subject}: ${body.slice(0, 100)}${body.length > 100 ? "..." : ""}`,
      actionUrl: `/dashboard/support/${ticketId}`,
      metadata: { ticket_id: ticketId },
    });

    // Trigger reply email
    try {
      await tasks.trigger("send-feedback-reply-email", {
        ticketId,
        messageId: message.id,
        subject: ticket.subject,
        body,
        userId: ticket.user_id,
      });
    } catch (triggerError) {
      console.error("Failed to trigger feedback reply email:", triggerError);
    }
  }

  revalidatePath("/admin/support");
  revalidatePath(`/admin/support/${ticketId}`);
  revalidatePath("/dashboard/support");
  revalidatePath(`/dashboard/support/${ticketId}`);
  return { success: true };
}

// ---------------------------------------------------------------------------
// 4. updateTicketStatus
// ---------------------------------------------------------------------------

export async function updateTicketStatus(ticketId: string, status: string) {
  await requireAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  if (!VALID_STATUSES.includes(status as FeedbackStatus)) {
    return { error: `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}` };
  }

  // Fetch ticket for context
  const { data: ticket, error: ticketError } = await supabase
    .from("feedback_tickets")
    .select("id, user_id, subject, status")
    .eq("id", ticketId)
    .single();

  if (ticketError || !ticket) {
    return { error: "Ticket not found" };
  }

  // Build update payload with timestamp fields
  const now = new Date().toISOString();
  const update: Record<string, unknown> = { status };

  if (status === "resolved") {
    update.resolved_at = now;
  } else if (status === "closed") {
    update.closed_at = now;
  }

  // Clear timestamps when moving back from resolved/closed
  if (status !== "resolved" && status !== "closed") {
    update.resolved_at = null;
    update.closed_at = null;
  }

  const { error: updateError } = await supabase
    .from("feedback_tickets")
    .update(update)
    .eq("id", ticketId);

  if (updateError) return { error: updateError.message };

  // Log activity
  await logActivity(supabase, {
    userId: ticket.user_id,
    actorId: user.id,
    category: "feedback",
    action: "ticket_status_updated",
    description: `Updated ticket status to ${status}: ${ticket.subject}`,
    targetType: "feedback_ticket",
    metadata: {
      ticket_id: ticketId,
      old_status: ticket.status,
      new_status: status,
    },
  });

  // Notify ticket owner of status change
  const statusLabel = status.replace("_", " ");
  await notifyUser({
    userId: ticket.user_id,
    type: "feedback",
    title: `Support ticket ${statusLabel}`,
    body: `Your ticket "${ticket.subject}" has been marked as ${statusLabel}.`,
    actionUrl: `/dashboard/support/${ticketId}`,
    metadata: { ticket_id: ticketId, status },
  });

  revalidatePath("/admin/support");
  revalidatePath(`/admin/support/${ticketId}`);
  revalidatePath("/dashboard/support");
  revalidatePath(`/dashboard/support/${ticketId}`);
  return { success: true };
}

// ---------------------------------------------------------------------------
// 5. assignTicket
// ---------------------------------------------------------------------------

export async function assignTicket(ticketId: string, adminId: string) {
  await requireAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  // Fetch ticket for context
  const { data: ticket, error: ticketError } = await supabase
    .from("feedback_tickets")
    .select("id, user_id, subject, assigned_to")
    .eq("id", ticketId)
    .single();

  if (ticketError || !ticket) {
    return { error: "Ticket not found" };
  }

  // Update assigned_to
  const { error: updateError } = await supabase
    .from("feedback_tickets")
    .update({ assigned_to: adminId })
    .eq("id", ticketId);

  if (updateError) return { error: updateError.message };

  // Log activity
  await logActivity(supabase, {
    userId: ticket.user_id,
    actorId: user.id,
    category: "feedback",
    action: "ticket_assigned",
    description: `Assigned ticket: ${ticket.subject}`,
    targetType: "feedback_ticket",
    metadata: {
      ticket_id: ticketId,
      previous_assigned_to: ticket.assigned_to,
      assigned_to: adminId,
    },
  });

  // Notify the assigned admin
  await notifyUser({
    userId: adminId,
    type: "feedback",
    title: "Support ticket assigned to you",
    body: `You've been assigned to: ${ticket.subject}`,
    actionUrl: `/admin/support/${ticketId}`,
    metadata: { ticket_id: ticketId },
  });

  revalidatePath("/admin/support");
  revalidatePath(`/admin/support/${ticketId}`);
  return { success: true };
}

// ---------------------------------------------------------------------------
// 6. updateTicketPriority
// ---------------------------------------------------------------------------

export async function updateTicketPriority(
  ticketId: string,
  priority: string
) {
  await requireAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  if (!VALID_PRIORITIES.includes(priority as FeedbackPriority)) {
    return {
      error: `Invalid priority. Must be one of: ${VALID_PRIORITIES.join(", ")}`,
    };
  }

  // Fetch ticket for context
  const { data: ticket, error: ticketError } = await supabase
    .from("feedback_tickets")
    .select("id, user_id, subject, priority")
    .eq("id", ticketId)
    .single();

  if (ticketError || !ticket) {
    return { error: "Ticket not found" };
  }

  // Update priority
  const { error: updateError } = await supabase
    .from("feedback_tickets")
    .update({ priority })
    .eq("id", ticketId);

  if (updateError) return { error: updateError.message };

  // Log activity
  await logActivity(supabase, {
    userId: ticket.user_id,
    actorId: user.id,
    category: "feedback",
    action: "ticket_priority_updated",
    description: `Updated ticket priority to ${priority}: ${ticket.subject}`,
    targetType: "feedback_ticket",
    metadata: {
      ticket_id: ticketId,
      old_priority: ticket.priority,
      new_priority: priority,
    },
  });

  revalidatePath("/admin/support");
  revalidatePath(`/admin/support/${ticketId}`);
  return { success: true };
}

// ---------------------------------------------------------------------------
// 7. getAdminUsers
// ---------------------------------------------------------------------------

export async function getAdminUsers() {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("profiles")
    .select("id, first_name, last_name")
    .eq("role", "admin")
    .eq("status", "active")
    .order("first_name", { ascending: true });

  if (error) {
    console.error("Failed to fetch admin users:", error.message);
    return [];
  }

  return data as { id: string; first_name: string; last_name: string }[];
}
