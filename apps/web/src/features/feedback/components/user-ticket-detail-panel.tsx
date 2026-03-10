"use client";

import { useState, useTransition, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { AttachmentUpload } from "./attachment-upload";
import { formatRelativeTime } from "./feedback-badges";
import { addMessage, reopenTicket } from "@/features/feedback/actions";
import { createClient } from "@/lib/supabase/client";
import type {
  FeedbackTicket,
  FeedbackMessage,
  FeedbackAttachment,
} from "@procraft/shared";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getPublicUrl(filePath: string): string {
  const supabase = createClient();
  const { data } = supabase.storage
    .from("feedback-attachments")
    .getPublicUrl(filePath);
  return data.publicUrl;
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
      <div className="max-w-[85%] space-y-1">
        <div
          className={`flex items-center gap-2 mb-1 ${isUser ? "justify-end" : ""}`}
        >
          <span className="text-xs font-medium">
            {isUser ? "You" : "Support"}
          </span>
          <span className="text-[10px] text-muted-foreground">
            {formatRelativeTime(timestamp)}
          </span>
        </div>
        <div
          className={`rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
            isUser
              ? "rounded-tr-sm bg-primary text-primary-foreground"
              : "rounded-tl-sm bg-muted"
          }`}
        >
          {body}
        </div>
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-1">
            {attachments.map((att) => {
              const url = getPublicUrl(att.file_path);
              const isImage = att.content_type.startsWith("image/");
              if (isImage) {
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
                  className="flex items-center gap-1 rounded border bg-background/50 px-2 py-1 text-xs hover:bg-muted transition-colors"
                >
                  <Download className="size-3 shrink-0" />
                  <span className="max-w-[140px] truncate">{att.file_name}</span>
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
// Main Component
// ---------------------------------------------------------------------------

interface UserTicketDetailPanelProps {
  ticket: FeedbackTicket;
  messages: FeedbackMessage[];
  attachments: FeedbackAttachment[];
  onUpdate: () => void;
}

export function UserTicketDetailPanel({
  ticket,
  messages,
  attachments,
  onUpdate,
}: UserTicketDetailPanelProps) {
  const [reopening, setReopening] = useState(false);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [isSending, startSendTransition] = useTransition();

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }, [messages]);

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

  async function handleReopen() {
    setReopening(true);
    const result = await reopenTicket(ticket.id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Ticket reopened.");
      onUpdate();
    }
    setReopening(false);
  }

  function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;

    startSendTransition(async () => {
      const formData = new FormData();
      formData.set("ticketId", ticket.id);
      formData.set("body", body.trim());
      for (const file of files) {
        formData.append("files", file);
      }
      const result = await addMessage(formData);
      if (result?.error) {
        toast.error(result.error);
      } else {
        toast.success("Reply sent.");
        setBody("");
        setFiles([]);
        onUpdate();
      }
    });
  }

  return (
    <div className="flex flex-col h-full">

      {/* Conversation thread — scrollable */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto p-4">
        <div className="space-y-4">
          {/* Initial ticket body */}
          <MessageBubble
            isUser
            body={ticket.body}
            timestamp={ticket.created_at}
            attachments={attachmentsByMessage.get(null) ?? []}
          />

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
      </div>

      {/* Reply form — pinned to bottom */}
      {!isClosed ? (
        <div className="shrink-0 border-t p-4 space-y-3">
          {ticket.status === "resolved" && (
            <div className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2">
              <span className="text-xs text-muted-foreground">This ticket has been resolved.</span>
              <Button
                variant="outline"
                size="sm"
                className="h-6 text-xs"
                onClick={handleReopen}
                disabled={reopening}
              >
                {reopening ? "Reopening..." : "Reopen"}
              </Button>
            </div>
          )}
          <form onSubmit={handleSendReply} className="space-y-3">
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write a reply..."
              rows={3}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y"
              disabled={isSending}
            />
            <div className="flex items-center justify-between">
              <AttachmentUpload files={files} onChange={setFiles} />
              <Button type="submit" disabled={isSending || !body.trim()} size="sm">
                {isSending ? "Sending..." : "Send"}
              </Button>
            </div>
          </form>
        </div>
      ) : (
        <div className="shrink-0 border-t p-4">
          <p className="text-sm text-muted-foreground text-center">
            This ticket is closed. No further replies can be added.
          </p>
        </div>
      )}
    </div>
  );
}
