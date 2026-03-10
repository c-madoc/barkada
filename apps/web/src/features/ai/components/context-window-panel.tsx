"use client";

import { useState, useCallback } from "react";
import { ScrollText, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { AI_MODELS, TOOL_PRESETS } from "@procraft/shared";
import type { AgentMessage, AgentToolPreset } from "@procraft/shared";
import { getConversationContext } from "../chat-queries";
import { cn } from "@/lib/utils";

interface ContextWindowPanelProps {
  conversationId: string | null;
  model: string;
  tools: AgentToolPreset;
}

interface ContextData {
  systemPrompt: string | null;
  messages: AgentMessage[];
}

export function ContextWindowPanel({
  conversationId,
  model,
  tools,
}: ContextWindowPanelProps) {
  const [data, setData] = useState<ContextData | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  const modelDef = AI_MODELS[model];
  const enabledTools = TOOL_PRESETS[tools];

  const handleOpen = useCallback(
    async (isOpen: boolean) => {
      setOpen(isOpen);
      if (isOpen && conversationId) {
        setLoading(true);
        try {
          const ctx = await getConversationContext(conversationId);
          setData(ctx);
        } catch {
          setData(null);
        } finally {
          setLoading(false);
        }
      }
    },
    [conversationId]
  );

  // Rough token estimate (~4 chars per token)
  let estimatedTokens = 0;
  if (data) {
    let totalChars = data.systemPrompt?.length ?? 0;
    for (const msg of data.messages) {
      totalChars += msg.content.length;
      const metaStr = JSON.stringify(msg.metadata);
      if (metaStr !== "{}") totalChars += metaStr.length;
    }
    estimatedTokens = Math.ceil(totalChars / 4);
  }

  return (
    <Sheet open={open} onOpenChange={handleOpen}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={!conversationId}
          title="View context window"
        >
          <ScrollText className="mr-2 h-4 w-4" />
          Context
        </Button>
      </SheetTrigger>
      <SheetContent className="sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Context Window</SheetTitle>
        </SheetHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-6 px-4 pb-6">
            {/* Token estimate */}
            {data && (
              <p className="text-sm text-muted-foreground">
                ~{estimatedTokens.toLocaleString()} tokens estimated
                {" · "}
                {data.messages.length} messages
              </p>
            )}

            {/* Model Configuration */}
            <Section title="Model Configuration">
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <span className="text-muted-foreground">Model</span>
                <span>{modelDef?.displayName ?? model}</span>
                <span className="text-muted-foreground">Provider</span>
                <span>{modelDef?.provider ?? "unknown"}</span>
                <span className="text-muted-foreground">Temperature</span>
                <span>{modelDef?.defaults.temperature ?? "—"}</span>
                <span className="text-muted-foreground">Max Tokens</span>
                <span>
                  {modelDef?.defaults.maxTokens?.toLocaleString() ?? "—"}
                </span>
                <span className="text-muted-foreground">Stream Mode</span>
                <span>{modelDef?.streamMode ?? "—"}</span>
                {modelDef?.supportsThinking && (
                  <>
                    <span className="text-muted-foreground">
                      Thinking Budget
                    </span>
                    <span>
                      {modelDef.defaults.thinkingBudget?.toLocaleString() ??
                        "—"}
                    </span>
                  </>
                )}
              </div>
            </Section>

            {/* System Prompt */}
            <Section title="System Prompt" defaultOpen={false}>
              {data?.systemPrompt ? (
                <pre className="whitespace-pre-wrap text-xs font-mono bg-muted/50 rounded-md p-3 max-h-80 overflow-y-auto">
                  {data.systemPrompt}
                </pre>
              ) : (
                <p className="text-sm text-muted-foreground italic">
                  Using default system prompt (defined in trigger/ai/agent.ts)
                </p>
              )}
            </Section>

            {/* Tools */}
            <Section title={`Tools (${enabledTools.length})`}>
              {enabledTools.length === 0 ? (
                <p className="text-sm text-muted-foreground italic">
                  No tools enabled
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {enabledTools.map((tool) => (
                    <Badge
                      key={tool}
                      variant="secondary"
                      className="font-mono text-xs"
                    >
                      {tool}
                    </Badge>
                  ))}
                </div>
              )}
            </Section>

            {/* Messages */}
            <Section
              title={`Messages (${data?.messages.length ?? 0})`}
              defaultOpen
            >
              {!data?.messages.length ? (
                <p className="text-sm text-muted-foreground italic">
                  No messages yet
                </p>
              ) : (
                <div className="space-y-1.5">
                  {data.messages.map((msg, i) => (
                    <MessageRow key={msg.id} message={msg} index={i} />
                  ))}
                </div>
              )}
            </Section>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

// ─── Collapsible section ───

function Section({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 text-sm font-semibold w-full text-left"
      >
        <ChevronRight
          className={cn(
            "h-4 w-4 transition-transform shrink-0",
            open && "rotate-90"
          )}
        />
        {title}
      </button>
      {open && <div className="mt-2 ml-6">{children}</div>}
    </div>
  );
}

// ─── Single message row ───

const TYPE_COLORS: Record<string, string> = {
  user: "bg-blue-500/10 text-blue-700 dark:text-blue-400",
  assistant: "bg-green-500/10 text-green-700 dark:text-green-400",
  tool_call: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  tool_result: "bg-purple-500/10 text-purple-700 dark:text-purple-400",
  thinking: "bg-pink-500/10 text-pink-700 dark:text-pink-400",
  scratch_pad: "bg-orange-500/10 text-orange-700 dark:text-orange-400",
};

function MessageRow({
  message,
  index,
}: {
  message: AgentMessage;
  index: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const hasContent = message.content.length > 0;
  const metaStr = JSON.stringify(message.metadata);
  const hasMetadata = metaStr !== "{}" && metaStr !== "null";

  const preview: string =
    message.type === "tool_call"
      ? String((message.metadata as Record<string, unknown>)?.name ?? "")
      : message.content.length > 120
        ? message.content.slice(0, 120) + "…"
        : message.content || "(empty)";

  return (
    <div className="border rounded-md text-xs">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1.5 w-full text-left p-2 hover:bg-muted/50 transition-colors"
      >
        <span className="text-muted-foreground w-4 text-right shrink-0 tabular-nums">
          {index}
        </span>
        <Badge
          variant="outline"
          className={cn(
            "font-mono text-[10px] px-1.5 py-0 shrink-0",
            TYPE_COLORS[message.type]
          )}
        >
          {message.type}
        </Badge>
        <span className="truncate text-muted-foreground flex-1 min-w-0">
          {preview}
        </span>
        <ChevronRight
          className={cn(
            "h-3 w-3 shrink-0 transition-transform text-muted-foreground",
            expanded && "rotate-90"
          )}
        />
      </button>
      {expanded && (
        <div className="border-t p-2 space-y-2">
          <div className="flex gap-2 text-muted-foreground">
            <span>Role: {message.role}</span>
            <span>·</span>
            <span>~{Math.ceil(message.content.length / 4)} tokens</span>
          </div>
          {hasContent && (
            <div>
              <span className="font-semibold text-muted-foreground">
                Content:
              </span>
              <pre className="whitespace-pre-wrap font-mono mt-1 bg-muted/50 rounded p-2 max-h-48 overflow-y-auto">
                {message.content}
              </pre>
            </div>
          )}
          {hasMetadata && (
            <div>
              <span className="font-semibold text-muted-foreground">
                Metadata:
              </span>
              <pre className="whitespace-pre-wrap font-mono mt-1 bg-muted/50 rounded p-2 max-h-48 overflow-y-auto">
                {JSON.stringify(message.metadata, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
