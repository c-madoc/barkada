import type { AgentToolSchema, AgentLLMEvent, AgentMessage } from "./agent-types";

/** How streaming chunks should be rendered by clients */
export type StreamMode = "append" | "replace";

/** Supported AI providers */
export type AIProviderName = "anthropic" | "inception";

/** Message format (OpenAI-compatible) */
export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Configuration passed to any model call */
export interface AIModelConfig {
  model: string;
  messages: AIMessage[];
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
}

/** Metadata about a completed AI call (for usage logging) */
export interface AIUsageInfo {
  provider: AIProviderName;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  estimatedCost?: number;
}

/** A streaming chunk from any provider */
export interface AIStreamChunk {
  /** Text content — delta for 'append' mode, full text for 'replace' mode */
  content: string;
  /** How client should render: 'append' concatenates, 'replace' overwrites */
  mode: StreamMode;
  /** True on the final chunk */
  done: boolean;
  /** Populated on the final chunk */
  usage?: AIUsageInfo;
}

/** Non-streaming response */
export interface AICompletionResult {
  content: string;
  usage: AIUsageInfo;
}

/** What every provider must implement (used in trigger/ only, type exported for reference) */
export interface AIProvider {
  name: AIProviderName;
  streamMode: StreamMode;
  complete(config: AIModelConfig): Promise<AICompletionResult>;
  stream(config: AIModelConfig): AsyncIterable<AIStreamChunk>;

  /** Stream responses with tool-calling support (used by agent loop) */
  streamWithTools?(
    config: AIModelConfig,
    tools: AgentToolSchema[],
  ): AsyncIterable<AgentLLMEvent>;

  /** Format agent messages (including tool results) into provider-native format */
  formatMessagesWithTools?(messages: AgentMessage[]): unknown[];
}

/** Payload for triggering AI tasks (used by both web and mobile callers) */
export interface AITaskPayload {
  model: string;
  messages: AIMessage[];
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
  userId?: string;
}
