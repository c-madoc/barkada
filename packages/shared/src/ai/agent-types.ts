import type { AIUsageInfo, StreamMode } from "./types";

// ─── Tool System ───

/** JSON Schema type (simplified for tool parameters) */
export type JsonSchema = Record<string, unknown>;

/** Provider-agnostic tool definition sent to LLMs */
export interface AgentToolSchema {
  name: string;
  description: string;
  parameters: JsonSchema;
}

/** A tool call parsed from any provider's response */
export interface AgentToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

/** Result of executing a tool */
export interface AgentToolResult {
  toolCallId: string;
  output: string;
  isError: boolean;
}

// ─── Agent LLM Events (yielded by providers) ───

export type AgentLLMEvent =
  | { type: "text"; content: string }
  | { type: "thinking"; content: string }
  | { type: "thinking_signature"; signature: string }
  | { type: "tool_call_start"; id: string; name: string }
  | { type: "tool_input_delta"; id: string; content: string }
  | { type: "tool_call"; id: string; name: string; input: Record<string, unknown> }
  | { type: "done"; usage?: AIUsageInfo };

// ─── Agent Events (streamed to UI) ───

export type AgentEvent =
  | { type: "thinking"; content: string }
  | { type: "thinking_start" }
  | { type: "thinking_delta"; content: string }
  | { type: "text"; content: string; done: boolean; mode?: StreamMode }
  | { type: "tool_call"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; toolCallId: string; output: string; isError: boolean }
  | { type: "confirmation_request"; toolCallId: string; tokenId: string; name: string; input: Record<string, unknown> }
  | { type: "scratch_pad"; content: string }
  | { type: "error"; message: string }
  | { type: "done" }
  | { type: "assistant_start"; messageId: string }
  | { type: "cancelled" };

// ─── Agent Messages (stored in DB, used for LLM context) ───

export type AgentMessageType =
  | "user"
  | "assistant"
  | "tool_call"
  | "tool_result"
  | "thinking"
  | "scratch_pad"
  | "confirmation";

export type AgentMessageRole = "user" | "assistant" | "tool";

export interface AgentMessage {
  id: string;
  conversationId: string;
  type: AgentMessageType;
  role: AgentMessageRole;
  content: string;
  metadata: Record<string, unknown>;
  sortOrder: number;
  createdAt: string;
}

// ─── Conversation ───

export interface AgentConversation {
  id: string;
  userId: string;
  title: string | null;
  model: string;
  systemPrompt: string | null;
  scratchPad: string;
  activeRunId: string | null;
  activeRunToken: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Task Payload ───

export interface AgentTaskPayload {
  conversationId: string;
  message: string;
  model: string;
  userId: string;
  enabledTools: string[];
}

export type AgentToolPreset = "admin" | "user" | "none";

export const TOOL_PRESETS: Record<AgentToolPreset, string[]> = {
  admin: ["list_tables", "describe_table", "query_database", "mutate_database", "scratch_pad_read", "scratch_pad_write"],
  user: [],
  none: [],
};

// ─── Chat UI Types (frontend message model) ───

export type ChatMessageRole = "user" | "assistant";
export type ChatMessageStatus = "streaming" | "complete";

export interface ChatStep {
  type: "thinking" | "tool_call" | "tool_result" | "confirmation_request" | "scratch_pad";
  content: string;
  metadata?: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: ChatMessageRole;
  content: string;
  model?: string;
  status: ChatMessageStatus;
  streamMode?: StreamMode;
  steps: ChatStep[];
  /** Step index at which text content should be rendered (steps before this render above text, steps at/after render below) */
  textIndex?: number;
}
