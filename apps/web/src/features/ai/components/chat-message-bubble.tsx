"use client";

import { memo, useState } from "react";
import { Bot, User, Brain, Database, StickyNote, ChevronRight, Loader2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatMessage, ChatStep } from "@procraft/shared";
import { AgentStep } from "./agent-step";
import { ConfirmationStep } from "./confirmation-step";
import { DiffusionText } from "./diffusion-text";
import { cn } from "@/lib/utils";

const markdownClasses =
  "prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-headings:my-2 prose-ul:my-1 prose-ol:my-1 prose-pre:my-2 prose-code:before:content-none prose-code:after:content-none";

// ─── User message bubble ───

export const ChatMessageBubble = memo(function ChatMessageBubble({
  message,
}: {
  message: ChatMessage;
}) {
  return (
    <div className="flex gap-3 justify-end">
      <div className="max-w-[80%] rounded-lg px-4 py-2 text-sm bg-primary text-primary-foreground">
        <pre className="whitespace-pre-wrap font-sans">{message.content}</pre>
      </div>
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary">
        <User className="h-4 w-4" />
      </div>
    </div>
  );
});

// ─── Assistant turn (groups consecutive assistant messages) ───

interface AssistantTurnBubbleProps {
  messages: ChatMessage[];
  onApprove: (tokenId: string) => Promise<void>;
  onDeny: (tokenId: string) => Promise<void>;
}

export const AssistantTurnBubble = memo(function AssistantTurnBubble({
  messages,
  onApprove,
  onDeny,
}: AssistantTurnBubbleProps) {
  // Collect all steps and find text content across the turn
  const allSteps: ChatStep[] = [];
  let textMessage: ChatMessage | null = null;
  let isStreaming = false;

  for (const msg of messages) {
    allSteps.push(...msg.steps);
    if (msg.content) textMessage = msg;
    if (msg.status === "streaming") isStreaming = true;
  }

  // Filter out think-tool results (keep the tool_call rendered as thinking)
  const isThinkResult = (step: ChatStep) => {
    if (step.type !== "tool_result") return false;
    const resultMeta = step.metadata as { toolCallId?: string };
    return allSteps.some(
      (s) =>
        s.type === "tool_call" &&
        (s.metadata as any)?.toolCallId === resultMeta?.toolCallId &&
        (s.metadata as any)?.name === "think",
    );
  };

  const confirmationSteps = allSteps.filter((s) => s.type === "confirmation_request");
  const displaySteps = allSteps.filter(
    (s) => s.type !== "confirmation_request" && !isThinkResult(s),
  );

  // Count meaningful steps (tool_results are part of tool_calls, not separate)
  const stepCount = displaySteps.filter(
    (s) => s.type === "thinking" || s.type === "tool_call" || s.type === "scratch_pad",
  ).length;

  const isStreamingSteps = isStreaming && !textMessage;

  // Empty streaming state — show loading indicator with bot icon
  if (stepCount === 0 && !textMessage && isStreaming) {
    return (
      <div className="flex gap-3 justify-start">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
          <Bot className="h-4 w-4 text-primary" />
        </div>
        <div className="rounded-lg px-4 py-2 text-sm bg-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Collapsible steps summary — no bot icon */}
      {stepCount > 0 && (
        <StepsSummary
          steps={displaySteps}
          count={stepCount}
          isStreaming={isStreamingSteps}
          onApprove={onApprove}
          onDeny={onDeny}
        />
      )}

      {/* Confirmation steps — always visible, need user action */}
      {confirmationSteps.map((step, i) => {
        const meta = step.metadata as {
          tokenId?: string;
          name?: string;
          input?: Record<string, unknown>;
        };
        if (!meta.tokenId) return null;
        return (
          <div key={`confirm-${i}`} className="ml-11">
            <ConfirmationStep
              name={meta.name ?? "unknown"}
              input={meta.input ?? {}}
              tokenId={meta.tokenId}
              onApprove={onApprove}
              onDeny={onDeny}
            />
          </div>
        );
      })}

      {/* Text content with bot icon */}
      {textMessage?.content && (
        <div className="flex gap-3 justify-start">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
            <Bot className="h-4 w-4 text-primary" />
          </div>
          <div className="max-w-[80%]">
            <div className="rounded-lg px-4 py-2 text-sm bg-muted">
              <MessageContent message={textMessage} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

// ─── Collapsible steps summary ───

function StepsSummary({
  steps,
  count,
  isStreaming,
  onApprove,
  onDeny,
}: {
  steps: ChatStep[];
  count: number;
  isStreaming: boolean;
  onApprove: (tokenId: string) => Promise<void>;
  onDeny: (tokenId: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="ml-11">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        <ChevronRight
          className={cn("h-3 w-3 transition-transform", open && "rotate-90")}
        />
        <span>
          {count} {count === 1 ? "step" : "steps"}
        </span>
        {isStreaming && <Loader2 className="h-3 w-3 animate-spin" />}
      </button>
      {open && (
        <div className="ml-5 mt-1 border-l pl-3 py-1">
          {steps.map((step, i) => (
            <StepRenderer
              key={i}
              step={step}
              isStreaming={isStreaming && i === steps.length - 1}
              onApprove={onApprove}
              onDeny={onDeny}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Individual step renderer ───

function StepRenderer({
  step,
  isStreaming,
  onApprove,
  onDeny,
}: {
  step: ChatStep;
  isStreaming: boolean;
  onApprove: (tokenId: string) => Promise<void>;
  onDeny: (tokenId: string) => Promise<void>;
}) {
  if (step.type === "thinking") {
    return (
      <AgentStep
        icon={<Brain className="h-3 w-3" />}
        label="Thinking..."
        defaultOpen={isStreaming}
        loading={isStreaming}
      >
        <p className="whitespace-pre-wrap">
          {step.content}
          {isStreaming && (
            <span className="inline-block w-1.5 h-3 bg-primary/50 animate-pulse ml-0.5 align-middle" />
          )}
        </p>
      </AgentStep>
    );
  }

  if (step.type === "tool_call") {
    const meta = step.metadata as {
      toolCallId?: string;
      name?: string;
      input?: Record<string, unknown>;
    };

    // Think tool → clean thinking step
    if (meta.name === "think") {
      const thought =
        ((meta.input as Record<string, unknown>)?.thought as string) ?? "";
      return (
        <AgentStep icon={<Brain className="h-3 w-3" />} label="Thinking...">
          <p className="whitespace-pre-wrap">{thought}</p>
        </AgentStep>
      );
    }

    return (
      <AgentStep
        icon={<Database className="h-3 w-3" />}
        label={`Used: ${meta.name ?? "unknown"}`}
      >
        <div className="space-y-2">
          <div>
            <span className="font-medium">Input:</span>
            <pre className="mt-1 whitespace-pre-wrap overflow-x-auto">
              {JSON.stringify(meta.input ?? {}, null, 2)}
            </pre>
          </div>
        </div>
      </AgentStep>
    );
  }

  if (step.type === "tool_result") {
    const meta = step.metadata as { toolCallId?: string; isError?: boolean };
    return (
      <AgentStep
        icon={<Database className="h-3 w-3" />}
        label={meta.isError ? "Tool Error" : "Tool Result"}
      >
        <pre className="whitespace-pre-wrap overflow-x-auto max-h-60 overflow-y-auto">
          {step.content}
        </pre>
      </AgentStep>
    );
  }

  if (step.type === "scratch_pad") {
    return (
      <AgentStep
        icon={<StickyNote className="h-3 w-3" />}
        label="Updated scratch pad"
      >
        <pre className="whitespace-pre-wrap">{step.content}</pre>
      </AgentStep>
    );
  }

  return null;
}

// ─── Message content (markdown / diffusion) ───

function MessageContent({ message }: { message: ChatMessage }) {
  if (message.status === "streaming" && message.streamMode === "replace") {
    return <DiffusionText content={message.content} />;
  }

  return (
    <div className={markdownClasses}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: ({ children }) => (
            <div className="overflow-x-auto">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {message.content}
      </ReactMarkdown>
    </div>
  );
}
