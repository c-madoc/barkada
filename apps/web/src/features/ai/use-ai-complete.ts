"use client";

import { useState, useCallback } from "react";
import { useRealtimeRun } from "@trigger.dev/react-hooks";
import type { AIMessage, AICompletionResult } from "@procraft/shared";
import { triggerAIComplete } from "./actions";

interface UseAICompleteOptions {
  model: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

interface UseAICompleteReturn {
  result: AICompletionResult | null;
  isLoading: boolean;
  error: string | null;
  send: (messages: AIMessage[]) => Promise<void>;
  reset: () => void;
}

export function useAIComplete(
  options: UseAICompleteOptions
): UseAICompleteReturn {
  const [result, setResult] = useState<AICompletionResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runInfo, setRunInfo] = useState<{
    runId: string;
    accessToken: string;
  } | null>(null);

  useRealtimeRun(runInfo?.runId ?? "", {
    accessToken: runInfo?.accessToken ?? "",
    enabled: !!runInfo,
    onComplete: (completedRun) => {
      setResult(completedRun.output as AICompletionResult);
      setIsLoading(false);
    },
  });

  const send = useCallback(
    async (messages: AIMessage[]) => {
      setIsLoading(true);
      setError(null);
      setResult(null);

      try {
        const res = await triggerAIComplete({
          model: options.model,
          messages,
          systemPrompt: options.systemPrompt,
          temperature: options.temperature,
          maxTokens: options.maxTokens,
        });

        setRunInfo({
          runId: res.runId,
          accessToken: res.publicAccessToken,
        });
      } catch (e) {
        setIsLoading(false);
        setError(
          e instanceof Error ? e.message : "Failed to start AI completion"
        );
      }
    },
    [options.model, options.systemPrompt, options.temperature, options.maxTokens]
  );

  const reset = useCallback(() => {
    setResult(null);
    setIsLoading(false);
    setError(null);
    setRunInfo(null);
  }, []);

  return { result, isLoading, error, send, reset };
}
