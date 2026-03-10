"use client";

import { useRef, useEffect, useCallback } from "react";
import { Bot, Loader2, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChatMessage } from "@procraft/shared";
import { ChatMessageBubble, AssistantTurnBubble } from "./chat-message-bubble";

interface ChatMessagesProps {
  messages: ChatMessage[];
  isRunning: boolean;
  onApprove?: (tokenId: string) => Promise<void>;
  onDeny?: (tokenId: string) => Promise<void>;
  onStop?: () => Promise<void>;
  emptyState?: React.ReactNode;
}

type RenderGroup =
  | { type: "user"; message: ChatMessage }
  | { type: "assistant-turn"; messages: ChatMessage[] };

function groupMessages(messages: ChatMessage[]): RenderGroup[] {
  const groups: RenderGroup[] = [];
  let i = 0;

  while (i < messages.length) {
    if (messages[i].role === "user") {
      groups.push({ type: "user", message: messages[i] });
      i++;
    } else {
      const turn: ChatMessage[] = [];
      while (i < messages.length && messages[i].role === "assistant") {
        turn.push(messages[i]);
        i++;
      }
      groups.push({ type: "assistant-turn", messages: turn });
    }
  }

  return groups;
}

const defaultEmptyState = (
  <div className="flex h-full items-center justify-center text-muted-foreground">
    <div className="text-center">
      <Bot className="mx-auto h-12 w-12 mb-4 opacity-50" />
      <p className="text-lg font-medium">AI Chat</p>
      <p className="text-sm">Send a message to start a conversation.</p>
    </div>
  </div>
);

const noopAsync = async () => {};

export function ChatMessages({
  messages,
  isRunning,
  onApprove,
  onDeny,
  onStop,
  emptyState,
}: ChatMessagesProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const hasContent = messages.length > 0;
  const groups = hasContent ? groupMessages(messages) : [];
  const lastGroup = groups[groups.length - 1];
  const showLoadingIndicator = isRunning && lastGroup?.type === "user";

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto py-4">
      {!hasContent ? (
        emptyState ?? defaultEmptyState
      ) : (
        <div className="space-y-4 px-1">
          {groups.map((group) => {
            if (group.type === "user") {
              return (
                <ChatMessageBubble
                  key={group.message.id}
                  message={group.message}
                />
              );
            }
            return (
              <AssistantTurnBubble
                key={group.messages[0].id}
                messages={group.messages}
                onApprove={onApprove ?? noopAsync}
                onDeny={onDeny ?? noopAsync}
              />
            );
          })}

          {/* Loading indicator before any streaming content */}
          {showLoadingIndicator && (
            <div className="flex gap-3 justify-start">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <Bot className="h-4 w-4 text-primary" />
              </div>
              <div className="max-w-[80%] rounded-lg px-4 py-2 text-sm bg-muted">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
            </div>
          )}

          {/* Stop button */}
          {isRunning && onStop && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                size="sm"
                onClick={onStop}
                className="gap-2"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop generating
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
