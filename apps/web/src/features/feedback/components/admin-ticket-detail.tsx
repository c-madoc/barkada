"use client";

import { useState, useTransition, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { MessageSquare, Lock } from "lucide-react";
import { AttachmentUpload } from "./attachment-upload";
import {
  CategoryBadge,
  PriorityBadge,
  StatusBadge,
  formatRelativeTime,
} from "./feedback-badges";
import { ConversationThread } from "./admin-conversation-thread";
import {
  updateTicketStatus,
  updateTicketPriority,
  assignTicket,
  addAdminMessage,
} from "@/features/feedback/admin-actions";
import type {
  FeedbackTicket,
  FeedbackMessage,
  FeedbackAttachment,
} from "@procraft/shared";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TicketWithSubmitter extends FeedbackTicket {
  submitter_first_name: string | null;
  submitter_last_name: string | null;
  submitter_email: string | null;
}

interface MessageWithAuthor extends FeedbackMessage {
  author_first_name: string | null;
  author_last_name: string | null;
  author_role: string | null;
}

interface AdminUser {
  id: string;
  first_name: string;
  last_name: string;
}

interface AdminTicketDetailProps {
  ticket: TicketWithSubmitter;
  messages: MessageWithAuthor[];
  attachments: FeedbackAttachment[];
  adminUsers: AdminUser[];
  onUpdate?: () => void;
}

// ---------------------------------------------------------------------------
// Reply Composer
// ---------------------------------------------------------------------------

function ReplyComposer({
  ticketId,
  onSent,
}: {
  ticketId: string;
  onSent: () => void;
}) {
  const [body, setBody] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;

    startTransition(async () => {
      const formData = new FormData();
      formData.set("ticketId", ticketId);
      formData.set("body", body.trim());
      formData.set("isInternal", isInternal ? "true" : "false");
      for (const file of files) {
        formData.append("files", file);
      }

      const result = await addAdminMessage(formData);
      if (result?.error) {
        toast.error(result.error);
      } else {
        toast.success(isInternal ? "Internal note added." : "Reply sent.");
        setBody("");
        setFiles([]);
        setIsInternal(false);
        onSent();
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-3">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant={!isInternal ? "default" : "outline"}
          size="sm"
          className="rounded-full"
          onClick={() => setIsInternal(false)}
        >
          <MessageSquare className="size-3.5 mr-1.5" />
          Public reply
        </Button>
        <Button
          type="button"
          variant={isInternal ? "default" : "outline"}
          size="sm"
          className="rounded-full"
          onClick={() => setIsInternal(true)}
        >
          <Lock className="size-3.5 mr-1.5" />
          Internal note
        </Button>
      </div>

      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={
          isInternal
            ? "Write an internal note (only visible to admins)..."
            : "Write a reply..."
        }
        rows={4}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y"
        disabled={isPending}
      />

      <div className="flex items-center justify-between">
        <AttachmentUpload files={files} onChange={setFiles} />
        <Button type="submit" disabled={isPending || !body.trim()} size="sm">
          {isPending
            ? "Sending..."
            : isInternal
              ? "Add note"
              : "Send reply"}
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Main Detail Component
// ---------------------------------------------------------------------------

export function AdminTicketDetail({
  ticket,
  messages,
  attachments,
  adminUsers,
  onUpdate,
}: AdminTicketDetailProps) {
  const router = useRouter();
  const [isStatusPending, startStatusTransition] = useTransition();
  const [isPriorityPending, startPriorityTransition] = useTransition();
  const [isAssignPending, startAssignTransition] = useTransition();

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }, [messages]);

  const submitterName =
    [ticket.submitter_first_name, ticket.submitter_last_name]
      .filter(Boolean)
      .join(" ") || "Unknown";

  function handleStatusChange(value: string) {
    startStatusTransition(async () => {
      const result = await updateTicketStatus(ticket.id, value);
      if (result?.error) {
        toast.error(result.error);
      } else {
        toast.success(`Status updated to ${value.replace("_", " ")}.`);
        onUpdate?.();
        router.refresh();
      }
    });
  }

  function handlePriorityChange(value: string) {
    startPriorityTransition(async () => {
      const result = await updateTicketPriority(ticket.id, value);
      if (result?.error) {
        toast.error(result.error);
      } else {
        toast.success(`Priority updated to ${value}.`);
        onUpdate?.();
        router.refresh();
      }
    });
  }

  function handleAssignChange(value: string) {
    startAssignTransition(async () => {
      const result = await assignTicket(ticket.id, value);
      if (result?.error) {
        toast.error(result.error);
      } else {
        toast.success("Ticket assigned.");
        onUpdate?.();
        router.refresh();
      }
    });
  }

  function handleReplySent() {
    onUpdate?.();
    router.refresh();
  }

  return (
    <div className="flex flex-col h-full">
      {/* Compact header bar */}
      <div className="shrink-0 px-4 py-3 space-y-2.5 border-b">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">{submitterName}</span>
          <span className="text-xs text-muted-foreground">·</span>
          <span className="text-xs text-muted-foreground">
            {formatRelativeTime(ticket.created_at)}
          </span>
          <span className="text-xs text-muted-foreground">·</span>
          <CategoryBadge category={ticket.category} />
          <PriorityBadge priority={ticket.priority} />
          <StatusBadge status={ticket.status} />
        </div>

        {/* Inline action controls */}
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={ticket.status}
            onValueChange={handleStatusChange}
            disabled={isStatusPending}
          >
            <SelectTrigger className="h-7 w-[120px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={ticket.priority}
            onValueChange={handlePriorityChange}
            disabled={isPriorityPending}
          >
            <SelectTrigger className="h-7 w-[100px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="urgent">Urgent</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={ticket.assigned_to ?? "unassigned"}
            onValueChange={(val) => {
              if (val !== "unassigned") handleAssignChange(val);
            }}
            disabled={isAssignPending}
          >
            <SelectTrigger className="h-7 w-[130px] text-xs">
              <SelectValue placeholder="Unassigned" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="unassigned" disabled>
                Unassigned
              </SelectItem>
              {adminUsers.map((admin) => (
                <SelectItem key={admin.id} value={admin.id}>
                  {admin.first_name} {admin.last_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Conversation — scrollable */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto p-4">
        <ConversationThread
          ticket={ticket}
          messages={messages}
          attachments={attachments}
        />
      </div>

      {/* Reply Composer — pinned to bottom */}
      <div className="shrink-0 border-t p-4">
        <ReplyComposer ticketId={ticket.id} onSent={handleReplySent} />
      </div>
    </div>
  );
}
