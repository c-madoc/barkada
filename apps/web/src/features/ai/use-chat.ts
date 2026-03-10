"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRealtimeRunWithStreams } from "@trigger.dev/react-hooks";
import type {
  AgentConversation,
  AgentEvent,
  AgentToolPreset,
  ChatMessage,
} from "@procraft/shared";
import { startChat, stopChat, confirmToolCall } from "./chat-actions";
import { reduceAgentEvent, agentMessagesToChat } from "./chat-reducer";
import { getConversationMessages } from "./chat-queries";

interface UseChatOptions {
  model: string;
  tools?: AgentToolPreset;
  initialConversations?: AgentConversation[];
}

export interface ChatState {
  messages: ChatMessage[];
  conversations: AgentConversation[];
  activeConversationId: string | null;
  isRunning: boolean;
  error: string | null;
  send: (message: string) => Promise<void>;
  stop: () => Promise<void>;
  approve: (tokenId: string) => Promise<void>;
  deny: (tokenId: string) => Promise<void>;
  selectConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  newChat: () => void;
}

const EMPTY_PARTS: string[] = [];

export function useChat(options: UseChatOptions): ChatState {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState(options.initialConversations ?? []);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runInfo, setRunInfo] = useState<{ runId: string; accessToken: string } | null>(null);

  const activeModelRef = useRef(options.model);
  activeModelRef.current = options.model;

  const toolsRef = useRef(options.tools ?? "none");
  toolsRef.current = options.tools ?? "none";

  // The Trigger.dev hook accumulates stream parts across all runs in a single
  // append-only array. processedCountRef tracks our position — it must NEVER
  // be reset between runs, only on component mount.
  const processedCountRef = useRef(0);

  // Subscribe to Trigger.dev Realtime
  const { run, streams } = useRealtimeRunWithStreams<any, { "agent-events": string }>(
    runInfo?.runId ?? "",
    {
      accessToken: runInfo?.accessToken ?? "",
      enabled: !!runInfo,
    }
  );

  const parts = streams?.["agent-events"] ?? EMPTY_PARTS;

  // Process new stream events incrementally.
  // Only processes parts we haven't seen yet (new events from the current run).
  // Events are sorted by _seq within each batch to handle out-of-order delivery.
  useEffect(() => {
    if (parts.length === 0 || parts.length <= processedCountRef.current) return;

    const newParts = parts.slice(processedCountRef.current);
    processedCountRef.current = parts.length;

    const newEvents: AgentEvent[] = [];
    for (const part of newParts) {
      try {
        newEvents.push(JSON.parse(part));
      } catch {
        // Skip malformed events
      }
    }

    if (newEvents.length === 0) return;

    // Sort by _seq within this batch to fix out-of-order delivery
    newEvents.sort((a: any, b: any) => (a._seq ?? 0) - (b._seq ?? 0));

    setMessages((prev) => {
      let updated = prev;
      for (const event of newEvents) {
        updated = reduceAgentEvent(updated, event, activeModelRef.current);
      }
      return updated;
    });

    const lastEvent = newEvents[newEvents.length - 1];
    if (lastEvent.type === "done" || lastEvent.type === "cancelled") {
      setIsRunning(false);
    }
    if (lastEvent.type === "error") {
      setError((lastEvent as any).message);
    }
  }, [parts]);

  // Fallback: handle run failure/cancellation from the run status.
  useEffect(() => {
    if (!run) return;
    if (run.isFailed || run.isCancelled) {
      setIsRunning(false);
      setMessages((prev) => {
        const hasStreaming = prev.some((m) => m.status === "streaming");
        if (!hasStreaming) return prev;
        return prev.map((m) =>
          m.status === "streaming" ? { ...m, status: "complete" as const } : m
        );
      });
      if (run.isFailed) {
        setError("Agent task failed");
      }
    }
  }, [run?.status]);

  // When run completes, finalize and update conversation list
  const prevIsRunningRef = useRef(false);
  if (prevIsRunningRef.current && !isRunning && activeConversationId) {
    prevIsRunningRef.current = false;

    setMessages((prev) => {
      const hasStreaming = prev.some((m) => m.status === "streaming");
      if (!hasStreaming) return prev;
      return prev.map((m) =>
        m.status === "streaming" ? { ...m, status: "complete" as const } : m
      );
    });

    const convId = activeConversationId;
    setConversations((prev) => {
      if (prev.some((c) => c.id === convId)) return prev;
      return [
        {
          id: convId,
          userId: "",
          title: null,
          model: activeModelRef.current,
          systemPrompt: null,
          scratchPad: "",
          activeRunId: null,
          activeRunToken: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        ...prev,
      ];
    });
  }
  prevIsRunningRef.current = isRunning;

  const send = useCallback(
    async (message: string) => {
      const trimmed = message.trim();
      if (!trimmed || isRunning) return;

      setIsRunning(true);
      setError(null);

      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: trimmed,
        status: "complete",
        steps: [],
      };
      setMessages((prev) => [...prev, userMsg]);

      try {
        const result = await startChat({
          conversationId: activeConversationId ?? undefined,
          message: trimmed,
          model: activeModelRef.current,
          tools: toolsRef.current,
        });

        setActiveConversationId(result.conversationId);
        setRunInfo({
          runId: result.runId,
          accessToken: result.publicAccessToken,
        });
      } catch (e) {
        setIsRunning(false);
        setError(e instanceof Error ? e.message : "Failed to start chat");
      }
    },
    [isRunning, activeConversationId]
  );

  const stop = useCallback(async () => {
    if (!runInfo) return;
    try {
      await stopChat(runInfo.runId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to stop");
    }
    setIsRunning(false);
    setMessages((prev) =>
      prev.map((m) =>
        m.status === "streaming" ? { ...m, status: "complete" as const } : m
      )
    );
  }, [runInfo]);

  const approve = useCallback(async (tokenId: string) => {
    try {
      await confirmToolCall(tokenId, true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to confirm");
    }
  }, []);

  const deny = useCallback(async (tokenId: string) => {
    try {
      await confirmToolCall(tokenId, false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to deny");
    }
  }, []);

  const selectConversation = useCallback(
    (id: string) => {
      setRunInfo(null);
      setIsRunning(false);
      setError(null);
      setActiveConversationId(id);

      const conv = conversations.find((c) => c.id === id);
      const convModel = conv?.model ?? activeModelRef.current;

      getConversationMessages(id).then((dbMessages) => {
        const chatMessages = agentMessagesToChat(dbMessages, convModel);
        setMessages(chatMessages);

        if (conv?.activeRunId && conv?.activeRunToken) {
          setRunInfo({
            runId: conv.activeRunId,
            accessToken: conv.activeRunToken,
          });
          setIsRunning(true);
        }
      });
    },
    [conversations]
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      const { deleteConversation: deleteConv } = await import("./chat-queries");
      await deleteConv(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setMessages([]);
        setRunInfo(null);
        setIsRunning(false);
      }
    },
    [activeConversationId]
  );

  const newChat = useCallback(() => {
    setRunInfo(null);
    setIsRunning(false);
    setError(null);
    setActiveConversationId(null);
    setMessages([]);
  }, []);

  return {
    messages,
    conversations,
    activeConversationId,
    isRunning,
    error,
    send,
    stop,
    approve,
    deny,
    selectConversation,
    deleteConversation,
    newChat,
  };
}
