"use client";

import { Badge } from "@/components/ui/badge";
import { Paperclip, Download, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatTimestamp } from "./feedback-badges";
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

interface ConversationThreadProps {
  ticket: TicketWithSubmitter;
  messages: MessageWithAuthor[];
  attachments: FeedbackAttachment[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getInitials(first: string | null, last: string | null): string {
  const f = first?.charAt(0)?.toUpperCase() ?? "";
  const l = last?.charAt(0)?.toUpperCase() ?? "";
  return f + l || "?";
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ConversationThread({
  ticket,
  messages,
  attachments,
}: ConversationThreadProps) {
  const supabase = createClient();

  function getAttachmentsForMessage(messageId: string | null) {
    return attachments.filter((a) => a.message_id === messageId);
  }

  function getAttachmentUrl(filePath: string) {
    const { data } = supabase.storage
      .from("feedback-attachments")
      .getPublicUrl(filePath);
    return data.publicUrl;
  }

  function renderAttachments(atts: FeedbackAttachment[]) {
    if (atts.length === 0) return null;
    return (
      <div className="mt-2 flex flex-wrap gap-1.5">
        {atts.map((att) => {
          const url = getAttachmentUrl(att.file_path);
          const isImage = att.content_type.startsWith("image/");
          return (
            <a
              key={att.id}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 rounded border bg-background/50 px-2 py-1 text-xs hover:bg-muted transition-colors"
            >
              {isImage ? (
                <Paperclip className="size-3 shrink-0" />
              ) : (
                <Download className="size-3 shrink-0" />
              )}
              <span className="max-w-[140px] truncate">{att.file_name}</span>
            </a>
          );
        })}
      </div>
    );
  }

  const submitterName =
    [ticket.submitter_first_name, ticket.submitter_last_name]
      .filter(Boolean)
      .join(" ") || "User";

  return (
    <div className="space-y-3">
      {/* Original ticket body — always from the user */}
      <UserMessage
        name={submitterName}
        initials={getInitials(ticket.submitter_first_name, ticket.submitter_last_name)}
        timestamp={ticket.created_at}
        body={ticket.body}
        attachments={renderAttachments(getAttachmentsForMessage(null))}
      />

      {/* Messages */}
      {messages.map((msg) => {
        const authorName =
          [msg.author_first_name, msg.author_last_name]
            .filter(Boolean)
            .join(" ") || "Unknown";
        const initials = getInitials(msg.author_first_name, msg.author_last_name);
        const isAdmin = msg.author_role === "admin";
        const isInternal = msg.is_internal;
        const msgAttachments = renderAttachments(getAttachmentsForMessage(msg.id));

        if (isInternal) {
          return (
            <InternalNote
              key={msg.id}
              name={authorName}
              timestamp={msg.created_at}
              body={msg.body}
              attachments={msgAttachments}
            />
          );
        }

        if (isAdmin) {
          return (
            <AdminMessage
              key={msg.id}
              name={authorName}
              initials={initials}
              timestamp={msg.created_at}
              body={msg.body}
              attachments={msgAttachments}
            />
          );
        }

        return (
          <UserMessage
            key={msg.id}
            name={authorName}
            initials={initials}
            timestamp={msg.created_at}
            body={msg.body}
            attachments={msgAttachments}
          />
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// User message — left-aligned
// ---------------------------------------------------------------------------

function UserMessage({
  name,
  initials,
  timestamp,
  body,
  attachments,
}: {
  name: string;
  initials: string;
  timestamp: string;
  body: string;
  attachments: React.ReactNode;
}) {
  return (
    <div className="flex gap-2.5 max-w-[85%]">
      <div className="size-7 rounded-full bg-muted flex items-center justify-center shrink-0 mt-0.5">
        <span className="text-[10px] font-medium text-muted-foreground">{initials}</span>
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-medium">{name}</span>
          <span className="text-[10px] text-muted-foreground">{formatTimestamp(timestamp)}</span>
        </div>
        <div className="rounded-2xl rounded-tl-sm bg-muted px-3.5 py-2.5">
          <p className="text-sm whitespace-pre-wrap">{body}</p>
          {attachments}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Admin message — right-aligned
// ---------------------------------------------------------------------------

function AdminMessage({
  name,
  initials,
  timestamp,
  body,
  attachments,
}: {
  name: string;
  initials: string;
  timestamp: string;
  body: string;
  attachments: React.ReactNode;
}) {
  return (
    <div className="flex gap-2.5 max-w-[85%] ml-auto flex-row-reverse">
      <div className="size-7 rounded-full bg-primary flex items-center justify-center shrink-0 mt-0.5">
        <span className="text-[10px] font-medium text-primary-foreground">{initials}</span>
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2 mb-1 justify-end">
          <span className="text-[10px] text-muted-foreground">{formatTimestamp(timestamp)}</span>
          <span className="text-xs font-medium">{name}</span>
          <Badge variant="outline" className="text-[10px] py-0">Admin</Badge>
        </div>
        <div className="rounded-2xl rounded-tr-sm bg-primary text-primary-foreground px-3.5 py-2.5">
          <p className="text-sm whitespace-pre-wrap">{body}</p>
          {attachments}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Internal note — centered, subtle amber tint, no left border
// ---------------------------------------------------------------------------

function InternalNote({
  name,
  timestamp,
  body,
  attachments,
}: {
  name: string;
  timestamp: string;
  body: string;
  attachments: React.ReactNode;
}) {
  return (
    <div className="mx-6">
      <div className="rounded-lg border border-dashed border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20 px-3.5 py-2.5">
        <div className="flex items-center gap-2 mb-1">
          <Lock className="size-3 text-amber-600 dark:text-amber-400" />
          <span className="text-[10px] font-medium text-amber-700 dark:text-amber-400 uppercase tracking-wider">
            Internal note
          </span>
          <span className="text-[10px] text-muted-foreground ml-auto">
            {name} &middot; {formatTimestamp(timestamp)}
          </span>
        </div>
        <p className="text-sm whitespace-pre-wrap text-amber-900/80 dark:text-amber-100/70">{body}</p>
        {attachments}
      </div>
    </div>
  );
}
