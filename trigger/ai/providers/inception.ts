import type {
  AIProvider,
  AIModelConfig,
  AIStreamChunk,
  AgentToolSchema,
  AgentLLMEvent,
  AgentMessage,
} from "@procraft/shared";

const INCEPTION_BASE_URL = "https://api.inceptionlabs.ai/v1";

export function createInceptionProvider(apiKey: string): AIProvider {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };

  return {
    name: "inception",
    streamMode: "replace",

    async complete(config: AIModelConfig) {
      const res = await fetch(`${INCEPTION_BASE_URL}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: config.model,
          messages: config.messages,
          max_tokens: config.maxTokens ?? 4096,
          temperature: config.temperature ?? 0.7,
          stream: false,
        }),
      });

      if (!res.ok) {
        throw new Error(
          `Inception API error: ${res.status} ${await res.text()}`
        );
      }

      const data = await res.json();
      const choice = data.choices[0];

      return {
        content: choice.message.content,
        usage: {
          provider: "inception",
          model: config.model,
          inputTokens: data.usage?.prompt_tokens,
          outputTokens: data.usage?.completion_tokens,
        },
      };
    },

    async *stream(config: AIModelConfig): AsyncIterable<AIStreamChunk> {
      const res = await fetch(`${INCEPTION_BASE_URL}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: config.model,
          messages: config.messages,
          max_tokens: config.maxTokens ?? 4096,
          temperature: config.temperature ?? 0.7,
          stream: true,
          stream_options: { include_usage: true },
          diffusing: true,
        }),
      });

      if (!res.ok) {
        throw new Error(
          `Inception API error: ${res.status} ${await res.text()}`
        );
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let lastContent = "";
      let streamUsage: { prompt_tokens?: number; completion_tokens?: number } | undefined;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop()!;

        for (const line of lines) {
          if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
          try {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.usage) {
              streamUsage = parsed.usage;
            }
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta != null) {
              lastContent = delta;
              yield { content: delta, mode: "replace", done: false };
            }
          } catch {
            // Skip malformed JSON chunks
          }
        }
      }

      yield {
        content: lastContent,
        mode: "replace",
        done: true,
        usage: streamUsage
          ? {
              provider: "inception",
              model: config.model,
              inputTokens: streamUsage.prompt_tokens,
              outputTokens: streamUsage.completion_tokens,
            }
          : undefined,
      };
    },

    formatMessagesWithTools(messages: AgentMessage[]): unknown[] {
      const formatted: unknown[] = [];

      for (const msg of messages) {
        if (msg.type === "user") {
          formatted.push({ role: "user", content: msg.content });
        } else if (msg.type === "assistant") {
          formatted.push({ role: "assistant", content: msg.content });
        } else if (msg.type === "tool_call") {
          const meta = msg.metadata as { toolCallId?: string; name?: string; input?: Record<string, unknown> };
          const lastMsg = formatted[formatted.length - 1] as any;
          const toolCall = {
            id: meta.toolCallId ?? msg.id,
            type: "function",
            function: {
              name: meta.name ?? "unknown",
              arguments: JSON.stringify(meta.input ?? {}),
            },
          };

          if (lastMsg?.role === "assistant" && lastMsg.tool_calls) {
            lastMsg.tool_calls.push(toolCall);
          } else if (lastMsg?.role === "assistant") {
            lastMsg.tool_calls = [toolCall];
          } else {
            formatted.push({
              role: "assistant",
              content: null,
              tool_calls: [toolCall],
            });
          }
        } else if (msg.type === "tool_result") {
          const meta = msg.metadata as { toolCallId?: string };
          formatted.push({
            role: "tool",
            tool_call_id: meta.toolCallId ?? "",
            content: msg.content,
          });
        }
        // Skip thinking, scratch_pad, confirmation
      }

      return formatted;
    },

    async *streamWithTools(
      config: AIModelConfig,
      tools: AgentToolSchema[],
    ): AsyncIterable<AgentLLMEvent> {
      const openaiTools = tools.map((t) => ({
        type: "function" as const,
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      }));

      const res = await fetch(`${INCEPTION_BASE_URL}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: config.model,
          messages: config.messages,
          max_tokens: config.maxTokens ?? 4096,
          temperature: config.temperature ?? 0.7,
          stream: true,
          stream_options: { include_usage: true },
          tools: openaiTools,
          diffusing: true,
        }),
      });

      if (!res.ok) {
        throw new Error(
          `Inception API error: ${res.status} ${await res.text()}`
        );
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let streamUsage: { prompt_tokens?: number; completion_tokens?: number } | undefined;

      const toolCalls = new Map<number, { id: string; name: string; args: string }>();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop()!;

        for (const line of lines) {
          if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
          try {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.usage) {
              streamUsage = parsed.usage;
            }

            const choice = parsed.choices?.[0];
            if (!choice) continue;

            const delta = choice.delta;
            if (!delta) continue;

            if (delta.content) {
              yield { type: "text", content: delta.content };
            }

            if (delta.tool_calls) {
              for (const tc of delta.tool_calls) {
                const idx = tc.index ?? 0;
                if (!toolCalls.has(idx)) {
                  toolCalls.set(idx, { id: tc.id ?? "", name: tc.function?.name ?? "", args: "" });
                }
                const tracked = toolCalls.get(idx)!;
                if (tc.id) tracked.id = tc.id;
                if (tc.function?.name) tracked.name = tc.function.name;
                if (tc.function?.arguments) tracked.args += tc.function.arguments;
              }
            }

            if (choice.finish_reason === "tool_calls" || choice.finish_reason === "stop") {
              for (const [, tc] of toolCalls) {
                if (tc.name) {
                  let parsedInput: Record<string, unknown> = {};
                  try {
                    parsedInput = tc.args ? JSON.parse(tc.args) : {};
                  } catch {
                    // Malformed
                  }
                  yield { type: "tool_call", id: tc.id, name: tc.name, input: parsedInput };
                }
              }
              toolCalls.clear();
            }
          } catch {
            // Skip malformed
          }
        }
      }

      // Emit any remaining tool calls not flushed
      for (const [, tc] of toolCalls) {
        if (tc.name) {
          let parsedInput: Record<string, unknown> = {};
          try { parsedInput = tc.args ? JSON.parse(tc.args) : {}; } catch {}
          yield { type: "tool_call", id: tc.id, name: tc.name, input: parsedInput };
        }
      }

      yield {
        type: "done",
        usage: streamUsage
          ? {
              provider: "inception",
              model: config.model,
              inputTokens: streamUsage.prompt_tokens,
              outputTokens: streamUsage.completion_tokens,
            }
          : undefined,
      };
    },
  };
}
