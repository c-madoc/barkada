import { useState, useEffect, useCallback } from "react";
import { useRealtimeRun } from "@trigger.dev/react-hooks";
import type { AIMessage } from "@procraft/shared";
import { useAuth } from "@/providers/auth-provider";

const API_BASE = process.env.EXPO_PUBLIC_SITE_URL;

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
  const { session } = useAuth();
  const [content, setContent] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runInfo, setRunInfo] = useState<{
    runId: string;
    accessToken: string;
  } | null>(null);

  const { run } = useRealtimeRun(runInfo?.runId ?? "", {
    accessToken: runInfo?.accessToken ?? "",
    enabled: !!runInfo,
  });

  useEffect(() => {
    if (!run) return;

    if (run.status === "COMPLETED") {
      setIsStreaming(false);
    } else if (run.status === "FAILED") {
      setIsStreaming(false);
      setError("AI task failed");
    }
  }, [run?.status]);

  const send = useCallback(
    async (messages: AIMessage[]) => {
      if (!session?.access_token) {
        setError("Not authenticated");
        return;
      }

      setIsStreaming(true);
      setError(null);
      setContent("");

      try {
        const res = await fetch(`${API_BASE}/api/ai/trigger`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            model: options.model,
            messages,
            systemPrompt: options.systemPrompt,
            temperature: options.temperature,
            maxTokens: options.maxTokens,
            stream: true,
          }),
        });

        if (!res.ok) throw new Error(`API error: ${res.status}`);

        const data = await res.json();
        setRunInfo({
          runId: data.runId,
          accessToken: data.publicAccessToken,
        });
      } catch (e) {
        setIsStreaming(false);
        setError(e instanceof Error ? e.message : "Failed to start AI stream");
      }
    },
    [
      session?.access_token,
      options.model,
      options.systemPrompt,
      options.temperature,
      options.maxTokens,
    ]
  );

  const reset = useCallback(() => {
    setContent("");
    setIsStreaming(false);
    setError(null);
    setRunInfo(null);
  }, []);

  return { content, isStreaming, error, send, reset };
}
