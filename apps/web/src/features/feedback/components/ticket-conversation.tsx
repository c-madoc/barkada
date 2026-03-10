"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { AttachmentUpload } from "@/features/feedback/components/attachment-upload";
import { addMessage } from "@/features/feedback/actions";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { Download } from "lucide-react";
import type {
  FeedbackTicket,
  FeedbackMessage,
  FeedbackAttachment,
} from "@procraft/shared";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function relativeTime(date: string): string {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(date).toLocaleDateString("en-US");
}

function getPublicUrl(filePath: string): string {
  const supabase = createClient();
  const { data } = supabase.storage
    .from("feedback-attachments")
    .getPublicUrl(filePath);
  return data.publicUrl;
}

function isImage(contentType: string): boolean {
  return contentType.startsWith("image/");
}

// ---------------------------------------------------------------------------
// Message Bubble
// ---------------------------------------------------------------------------

function MessageBubble({
  isUser,
  body,
  timestamp,
  attachments,
}: {
  isUser: boolean;
  body: string;
  timestamp: string;
  attachments: FeedbackAttachment[];
}) {
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] sm:max-w-[70%] space-y-2 ${
          isUser ? "items-end" : "items-start"
        }`}
      >
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-medium">
            {isUser ? "You" : "Support"}
          </span>
          <span className="text-xs text-muted-foreground">
            {relativeTime(timestamp)}
          </span>
        </div>

        <div
          className={`rounded-lg px-4 py-2.5 text-sm whitespace-pre-wrap ${
            isUser
              ? "bg-primary text-primary-foreground"
              : "bg-muted"
          }`}
        >
          {body}
        </div>

        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-1.5">
            {attachments.map((att) => {
              const url = getPublicUrl(att.file_path);
              if (isImage(att.content_type)) {
                return (
                  <a
                    key={att.id}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-md border overflow-hidden hover:opacity-90 transition-opacity"
                  >
                    <img
                      src={url}
                      alt={att.file_name}
                      className="max-h-32 max-w-[200px] object-cover"
                    />
                  </a>
                );
              }
              return (
                <a
                  key={att.id}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 rounded-md border bg-muted/50 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors"
                >
                  <Download className="size-3.5 shrink-0" />
                  <span className="max-w-[140px] truncate">
                    {att.file_name}
                  </span>
                </a>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface TicketConversationProps {
  ticket: FeedbackTicket;
  messages: FeedbackMessage[];
  attachments: FeedbackAttachment[];
}

export function TicketConversation({
  ticket,
  messages,
  attachments,
}: TicketConversationProps) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);

  const [state, formAction, pending] = useActionState(
    async (
      _prev: { error?: string; success?: boolean } | null,
      formData: FormData
    ) => {
      formData.set("ticketId", ticket.id);
      for (const file of files) {
        formData.append("files", file);
      }
      const result = await addMessage(formData);
      return result;
    },
    null
  );

  useEffect(() => {
    if (state?.success) {
      toast.success("Reply sent.");
      setFiles([]);
      router.refresh();
    } else if (state?.error) {
      toast.error(state.error);
    }
  }, [state, router]);

  // Group attachments by message_id (null = initial ticket)
  const attachmentsByMessage = new Map<string | null, FeedbackAttachment[]>();
  for (const att of attachments) {
    const key = att.message_id;
    if (!attachmentsByMessage.has(key)) {
      attachmentsByMessage.set(key, []);
    }
    attachmentsByMessage.get(key)!.push(att);
  }

  const isClosed = ticket.status === "closed";

  return (
    <div className="space-y-6">
      <Separator />

      {/* Thread */}
      <div className="space-y-4">
        {/* Initial ticket body as first message */}
        <MessageBubble
          isUser
          body={ticket.body}
          timestamp={ticket.created_at}
          attachments={attachmentsByMessage.get(null) ?? []}
        />

        {/* Subsequent messages */}
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            isUser={msg.user_id === ticket.user_id}
            body={msg.body}
            timestamp={msg.created_at}
            attachments={attachmentsByMessage.get(msg.id) ?? []}
          />
        ))}
      </div>

      {/* Reply form */}
      {!isClosed && (
        <>
          <Separator />
          <form action={formAction} className="space-y-3">
            <Textarea
              name="body"
              placeholder="Write a reply..."
              rows={3}
              required
            />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <AttachmentUpload files={files} onChange={setFiles} />
              <Button type="submit" disabled={pending} className="self-end">
                {pending ? "Sending..." : "Send"}
              </Button>
            </div>
          </form>
        </>
      )}

      {isClosed && (
        <p className="text-sm text-muted-foreground text-center py-4">
          This ticket is closed. No further replies can be added.
        </p>
      )}
    </div>
  );
}
