"use client";

import { useState, useEffect, useCallback } from "react";
import { useRealtimeRunWithStreams } from "@trigger.dev/react-hooks";
import type { AIMessage, AIStreamChunk } from "@procraft/shared";
import { triggerAIStream } from "./actions";

interface UseAIStreamOptions {
  model: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

interface UseAIStreamReturn {
  content: string;
  isStreaming: boolean;
  error: string | null;
  send: (messages: AIMessage[]) => Promise<void>;
  reset: () => void;
}

export function useAIStream(options: UseAIStreamOptions): UseAIStreamReturn {
  const [content, setContent] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runInfo, setRunInfo] = useState<{
    runId: string;
    accessToken: string;
  } | null>(null);

  // Subscribe to both the run status and the "ai-output" stream.
  // This lets us detect run completion even if the done chunk is lost.
  const { run, streams } = useRealtimeRunWithStreams<
    any,
    { "ai-output": string }
  >(runInfo?.runId ?? "", {
    accessToken: runInfo?.accessToken ?? "",
    enabled: !!runInfo,
  });

  const parts = streams?.["ai-output"] ?? [];

  // Process stream chunks — parse JSON strings back to AIStreamChunk
  useEffect(() => {
    if (!parts || parts.length === 0) return;

    const chunks: AIStreamChunk[] = parts.map((p) => JSON.parse(p));
    const lastChunk = chunks[chunks.length - 1];

    if (lastChunk.mode === "replace") {
      // Diffusion mode: use latest chunk with content (skip empty done sentinel)
      const lastWithContent = [...chunks].reverse().find((c) => c.content !== "");
      if (lastWithContent) setContent(lastWithContent.content);
    } else {
      // Append mode: concatenate all deltas
      setContent(chunks.map((c) => c.content).join(""));
    }

    if (lastChunk.done) {
      setIsStreaming(false);
    }
  }, [parts]);

  // Fallback: when run completes, use task output as the authoritative
  // final content. This handles cases where the last stream parts are
  // lost due to a race between stream delivery and task completion.
  useEffect(() => {
    if (!run) return;
    if (run.isCompleted) {
      const output = run.output as { finalContent?: string } | undefined;
      if (output?.finalContent) {
        setContent(output.finalContent);
      }
      setIsStreaming(false);
    }
    if (run.isFailed || run.isCancelled) {
      setIsStreaming(false);
      setError("AI task failed");
    }
  }, [run?.status]);

  const send = useCallback(
    async (messages: AIMessage[]) => {
      setIsStreaming(true);
      setError(null);
      setContent("");

      try {
        const result = await triggerAIStream({
          model: options.model,
          messages,
          systemPrompt: options.systemPrompt,
          temperature: options.temperature,
          maxTokens: options.maxTokens,
        });

        setRunInfo({
          runId: result.runId,
          accessToken: result.publicAccessToken,
        });
      } catch (e) {
        setIsStreaming(false);
        setError(e instanceof Error ? e.message : "Failed to start AI stream");
      }
    },
    [options.model, options.systemPrompt, options.temperature, options.maxTokens]
  );

  const reset = useCallback(() => {
    setContent("");
    setIsStreaming(false);
    setError(null);
    setRunInfo(null);
  }, []);

  return { content, isStreaming, error, send, reset };
}
