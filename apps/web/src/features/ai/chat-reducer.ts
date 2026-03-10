import type { AgentEvent, ChatMessage, ChatStep, StreamMode } from "@procraft/shared";
import { getModelDefinition } from "@procraft/shared";

/**
 * Reduces an AgentEvent into the ChatMessage array.
 * Pure function — returns a new array (shallow copy with updated last message).
 */
export function reduceAgentEvent(
  messages: ChatMessage[],
  event: AgentEvent,
  model: string,
): ChatMessage[] {
  const streamMode = getModelDefinition(model).streamMode;

  if (event.type === "assistant_start") {
    // Idempotent: skip if this message already exists (duplicate event delivery)
    if (messages.some((m) => m.id === event.messageId)) {
      return messages;
    }

    // Mark any existing streaming messages as complete before creating new one
    const cleaned = messages.map((m) =>
      m.status === "streaming" ? { ...m, status: "complete" as const } : m
    );

    const newMsg: ChatMessage = {
      id: event.messageId,
      role: "assistant",
      content: "",
      model,
      status: "streaming",
      streamMode: getModelDefinition(model).streamMode,
      steps: [],
    };
    return [...cleaned, newMsg];
  }

  if (event.type === "cancelled") {
    return messages.map((m) =>
      m.status === "streaming" ? { ...m, status: "complete" as const } : m
    );
  }

  if (event.type === "text") {
    return reduceTextEvent(messages, event, model, streamMode);
  }
  if (event.type === "thinking") {
    return pushStep(messages, model, streamMode, {
      type: "thinking",
      content: event.content,
    });
  }
  if (event.type === "thinking_start") {
    return pushStep(messages, model, streamMode, {
      type: "thinking",
      content: "",
    });
  }
  if (event.type === "thinking_delta") {
    return appendToLastThinkingStep(messages, event.content);
  }
  if (event.type === "tool_call") {
    return pushStep(messages, model, streamMode, {
      type: "tool_call",
      content: "",
      metadata: { toolCallId: event.id, name: event.name, input: event.input },
    });
  }
  if (event.type === "tool_result") {
    return attachToolResult(messages, event.toolCallId, event.output, event.isError);
  }
  if (event.type === "confirmation_request") {
    return pushStep(messages, model, streamMode, {
      type: "confirmation_request",
      content: "",
      metadata: {
        toolCallId: event.toolCallId,
        tokenId: event.tokenId,
        name: event.name,
        input: event.input,
      },
    });
  }
  if (event.type === "scratch_pad") {
    return pushStep(messages, model, streamMode, {
      type: "scratch_pad",
      content: event.content,
    });
  }

  // "done" and "error" are handled by the hook, not the reducer
  return messages;
}

function reduceTextEvent(
  messages: ChatMessage[],
  event: { type: "text"; content: string; done: boolean; mode?: StreamMode },
  model: string,
  streamMode: StreamMode,
): ChatMessage[] {
  const last = messages[messages.length - 1];

  // If the last message is a streaming assistant message, update it
  if (last?.role === "assistant" && last.status === "streaming") {
    const updated = { ...last, steps: [...last.steps] };

    if (event.done) {
      updated.status = "complete";
    } else {
      // Record textIndex on first real text content so we know where to render it among steps
      if (updated.textIndex === undefined && event.content) {
        updated.textIndex = updated.steps.length;
      }
      const mode = event.mode ?? streamMode;
      if (mode === "replace") {
        updated.content = event.content;
      } else {
        updated.content = updated.content + event.content;
      }
    }

    return [...messages.slice(0, -1), updated];
  }

  // No streaming assistant — try to append to the last assistant (even if complete).
  // This handles duplicate event delivery where assistant_start was already processed
  // and the message was marked complete, but duplicate text events still arrive.
  if (last?.role === "assistant") {
    if (event.done && !event.content) {
      // Final empty sentinel — just ensure it's complete
      return [...messages.slice(0, -1), { ...last, status: "complete" as const }];
    }
    // Append to existing assistant rather than creating a ghost bubble
    const updated = { ...last, steps: [...last.steps] };
    if (updated.textIndex === undefined && event.content) {
      updated.textIndex = updated.steps.length;
    }
    const mode = event.mode ?? streamMode;
    if (mode === "replace") {
      updated.content = event.content;
    } else {
      updated.content = updated.content + event.content;
    }
    return [...messages.slice(0, -1), updated];
  }

  // No assistant message at all — final sentinel with no content, nothing to do
  if (event.done && !event.content) {
    return messages;
  }

  // Last resort: create a new message (assistant_start was somehow lost)
  const newMsg: ChatMessage = {
    id: crypto.randomUUID(),
    role: "assistant",
    content: event.content,
    model,
    status: event.done ? "complete" : "streaming",
    streamMode,
    steps: [],
  };

  return [...messages, newMsg];
}

function getOrCreateAssistant(
  messages: ChatMessage[],
  model: string,
  streamMode: StreamMode,
): [ChatMessage[], ChatMessage] {
  const last = messages[messages.length - 1];
  if (last?.role === "assistant" && last.status === "streaming") {
    return [messages.slice(0, -1), { ...last, steps: [...last.steps] }];
  }

  const newMsg: ChatMessage = {
    id: crypto.randomUUID(),
    role: "assistant",
    content: "",
    model,
    status: "streaming",
    streamMode,
    steps: [],
  };

  return [messages, newMsg];
}

function pushStep(
  messages: ChatMessage[],
  model: string,
  streamMode: StreamMode,
  step: ChatStep,
): ChatMessage[] {
  const [rest, assistant] = getOrCreateAssistant(messages, model, streamMode);
  assistant.steps.push(step);
  return [...rest, assistant];
}

function attachToolResult(
  messages: ChatMessage[],
  toolCallId: string,
  output: string,
  isError: boolean,
): ChatMessage[] {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "assistant") return messages;

  const updated = { ...last, steps: [...last.steps] };
  // Find matching tool_call step and add a tool_result step right after it
  const toolCallIndex = updated.steps.findIndex(
    (s) => s.type === "tool_call" && s.metadata?.toolCallId === toolCallId,
  );

  const resultStep: ChatStep = {
    type: "tool_result",
    content: output,
    metadata: { toolCallId, isError },
  };

  if (toolCallIndex >= 0) {
    // Insert result right after the tool_call
    updated.steps.splice(toolCallIndex + 1, 0, resultStep);
  } else {
    updated.steps.push(resultStep);
  }

  return [...messages.slice(0, -1), updated];
}

function appendToLastThinkingStep(
  messages: ChatMessage[],
  content: string,
): ChatMessage[] {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "assistant") return messages;

  const updated = { ...last, steps: [...last.steps] };
  // Find the last thinking step and append content
  for (let i = updated.steps.length - 1; i >= 0; i--) {
    if (updated.steps[i].type === "thinking") {
      updated.steps[i] = { ...updated.steps[i], content: updated.steps[i].content + content };
      return [...messages.slice(0, -1), updated];
    }
  }

  return messages;
}

/**
 * Convert DB agent_messages rows into ChatMessage[] for history display.
 * Groups consecutive non-user rows into a single assistant message.
 */
export function agentMessagesToChat(
  dbMessages: Array<{
    id: string;
    type: string;
    role: string;
    content: string;
    metadata: Record<string, unknown>;
  }>,
  model: string,
): ChatMessage[] {
  const result: ChatMessage[] = [];

  for (const msg of dbMessages) {
    if (msg.type === "user") {
      result.push({
        id: msg.id,
        role: "user",
        content: msg.content,
        status: "complete",
        steps: [],
      });
      continue;
    }

    // Non-user row — belongs to the current assistant message
    let assistant = result[result.length - 1];
    if (!assistant || assistant.role !== "assistant") {
      assistant = {
        id: msg.id,
        role: "assistant",
        content: "",
        model,
        status: "complete",
        steps: [],
      };
      result.push(assistant);
    }

    if (msg.type === "assistant") {
      // Append text content (there may be multiple assistant text chunks
      // separated by tool calls in the same turn)
      if (assistant.textIndex === undefined && msg.content) {
        assistant.textIndex = assistant.steps.length;
      }
      if (assistant.content && msg.content) {
        assistant.content += msg.content;
      } else if (msg.content) {
        assistant.content = msg.content;
      }
    } else if (msg.type === "thinking") {
      assistant.steps.push({ type: "thinking", content: msg.content });
    } else if (msg.type === "tool_call") {
      assistant.steps.push({
        type: "tool_call",
        content: "",
        metadata: msg.metadata,
      });
    } else if (msg.type === "tool_result") {
      assistant.steps.push({
        type: "tool_result",
        content: msg.content,
        metadata: msg.metadata,
      });
    } else if (msg.type === "scratch_pad") {
      assistant.steps.push({ type: "scratch_pad", content: msg.content });
    }
  }

  return result;
}
