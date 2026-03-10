import Anthropic from "@anthropic-ai/sdk";
import { getModelDefinition } from "@procraft/shared";
import type {
  AIProvider,
  AIModelConfig,
  AIStreamChunk,
  AgentToolSchema,
  AgentLLMEvent,
  AgentMessage,
} from "@procraft/shared";

export function createAnthropicProvider(apiKey: string): AIProvider {
  const client = new Anthropic({ apiKey });

  function buildSimpleMessages(config: AIModelConfig) {
    return config.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));
  }

  return {
    name: "anthropic",
    streamMode: "append",

    async complete(config: AIModelConfig) {
      const messages = buildSimpleMessages(config);

      const response = await client.messages.create({
        model: config.model,
        max_tokens: config.maxTokens ?? 4096,
        temperature: config.temperature ?? 0.7,
        system: config.systemPrompt,
        messages,
      });

      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");

      return {
        content: text,
        usage: {
          provider: "anthropic",
          model: config.model,
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
        },
      };
    },

    async *stream(config: AIModelConfig): AsyncIterable<AIStreamChunk> {
      const messages = buildSimpleMessages(config);

      const stream = client.messages.stream({
        model: config.model,
        max_tokens: config.maxTokens ?? 4096,
        temperature: config.temperature ?? 0.7,
        system: config.systemPrompt,
        messages,
      });

      for await (const event of stream) {
        if (
          event.type === "content_block_delta" &&
          event.delta.type === "text_delta"
        ) {
          yield { content: event.delta.text, mode: "append", done: false };
        }
      }

      const finalMessage = await stream.finalMessage();
      yield {
        content: "",
        mode: "append",
        done: true,
        usage: {
          provider: "anthropic",
          model: config.model,
          inputTokens: finalMessage.usage.input_tokens,
          outputTokens: finalMessage.usage.output_tokens,
        },
      };
    },

    formatMessagesWithTools(messages: AgentMessage[]): unknown[] {
      const formatted: Anthropic.MessageParam[] = [];

      for (const msg of messages) {
        if (msg.type === "user") {
          formatted.push({ role: "user", content: msg.content });
        } else if (msg.type === "thinking") {
          const thinkingBlock = {
            type: "thinking" as const,
            thinking: msg.content,
            signature: (msg.metadata?.signature as string) ?? "",
          };
          const lastMsg = formatted[formatted.length - 1];
          if (lastMsg && lastMsg.role === "assistant") {
            if (typeof lastMsg.content === "string") {
              lastMsg.content = [thinkingBlock, { type: "text" as const, text: lastMsg.content }];
            } else if (Array.isArray(lastMsg.content)) {
              (lastMsg.content as Anthropic.ContentBlockParam[]).push(thinkingBlock as any);
            }
          } else {
            formatted.push({
              role: "assistant",
              content: [thinkingBlock] as any,
            });
          }
        } else if (msg.type === "assistant") {
          const lastMsg = formatted[formatted.length - 1];
          if (lastMsg && lastMsg.role === "assistant") {
            if (typeof lastMsg.content === "string") {
              lastMsg.content = lastMsg.content + msg.content;
            } else if (Array.isArray(lastMsg.content)) {
              (lastMsg.content as Anthropic.ContentBlockParam[]).push({
                type: "text",
                text: msg.content,
              });
            }
          } else {
            formatted.push({ role: "assistant", content: msg.content });
          }
        } else if (msg.type === "tool_call") {
          const meta = msg.metadata as { toolCallId?: string; name?: string; input?: Record<string, unknown> };
          const lastMsg = formatted[formatted.length - 1];
          const toolUseBlock: Anthropic.ToolUseBlock = {
            type: "tool_use",
            id: meta.toolCallId ?? msg.id,
            name: meta.name ?? "unknown",
            input: meta.input ?? {},
          };

          if (lastMsg && lastMsg.role === "assistant") {
            if (typeof lastMsg.content === "string") {
              lastMsg.content = [
                { type: "text", text: lastMsg.content },
                toolUseBlock,
              ];
            } else if (Array.isArray(lastMsg.content)) {
              (lastMsg.content as Anthropic.ContentBlockParam[]).push(toolUseBlock);
            }
          } else {
            formatted.push({
              role: "assistant",
              content: [toolUseBlock],
            });
          }
        } else if (msg.type === "tool_result") {
          const meta = msg.metadata as { toolCallId?: string; isError?: boolean };
          formatted.push({
            role: "user",
            content: [
              {
                type: "tool_result",
                tool_use_id: meta.toolCallId ?? "",
                content: msg.content,
                is_error: meta.isError ?? false,
              },
            ],
          });
        }
        // Skip scratch_pad, confirmation — not sent to LLM
      }

      return formatted;
    },

    async *streamWithTools(
      config: AIModelConfig,
      tools: AgentToolSchema[],
    ): AsyncIterable<AgentLLMEvent> {
      const anthropicTools: Anthropic.Tool[] = tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters as Anthropic.Tool.InputSchema,
      }));

      const messages = buildSimpleMessages(config);

      const modelDef = getModelDefinition(config.model);

      const streamParams: Record<string, unknown> = {
        model: config.model,
        max_tokens: config.maxTokens ?? 4096,
        system: config.systemPrompt,
        messages,
        tools: anthropicTools,
      };

      if (modelDef.supportsThinking && modelDef.defaults.thinkingBudget) {
        streamParams.thinking = {
          type: "enabled",
          budget_tokens: modelDef.defaults.thinkingBudget,
        };
        streamParams.temperature = 1;
      } else {
        streamParams.temperature = config.temperature ?? 0.7;
      }

      const stream = client.messages.stream(streamParams as any);

      let currentToolId = "";
      let currentToolName = "";
      let currentToolInput = "";
      let inThinkingBlock = false;
      let thinkingSignature = "";

      for await (const event of stream) {
        if (event.type === "content_block_start") {
          if (event.content_block.type === "tool_use") {
            currentToolId = event.content_block.id;
            currentToolName = event.content_block.name;
            currentToolInput = "";
            yield { type: "tool_call_start", id: currentToolId, name: currentToolName };
          } else if ((event.content_block as any).type === "thinking") {
            inThinkingBlock = true;
            thinkingSignature = "";
          }
        } else if (event.type === "content_block_delta") {
          if (event.delta.type === "text_delta") {
            yield { type: "text", content: event.delta.text };
          } else if (event.delta.type === "thinking_delta") {
            yield { type: "thinking", content: (event.delta as any).thinking };
          } else if ((event.delta as any).type === "signature_delta") {
            thinkingSignature += (event.delta as any).signature;
          } else if (event.delta.type === "input_json_delta") {
            const partial = (event.delta as any).partial_json ?? "";
            currentToolInput += partial;
            yield { type: "tool_input_delta", id: currentToolId, content: partial };
          }
        } else if (event.type === "content_block_stop") {
          if (inThinkingBlock) {
            inThinkingBlock = false;
            if (thinkingSignature) {
              yield { type: "thinking_signature", signature: thinkingSignature };
            }
            thinkingSignature = "";
          } else if (currentToolId && currentToolName) {
            let parsedInput: Record<string, unknown> = {};
            try {
              parsedInput = currentToolInput ? JSON.parse(currentToolInput) : {};
            } catch {
              // Malformed JSON — pass empty
            }
            yield {
              type: "tool_call",
              id: currentToolId,
              name: currentToolName,
              input: parsedInput,
            };
            currentToolId = "";
            currentToolName = "";
            currentToolInput = "";
          }
        }
      }

      const finalMessage = await stream.finalMessage();
      yield {
        type: "done",
        usage: {
          provider: "anthropic",
          model: config.model,
          inputTokens: finalMessage.usage.input_tokens,
          outputTokens: finalMessage.usage.output_tokens,
        },
      };
    },
  };
}
