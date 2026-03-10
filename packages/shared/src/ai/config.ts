import type { AIProviderName, StreamMode } from "./types";

export interface ModelDefinition {
  id: string;
  provider: AIProviderName;
  displayName: string;
  streamMode: StreamMode;
  supportsThinking?: boolean;
  defaults: {
    temperature: number;
    maxTokens: number;
    thinkingBudget?: number;
  };
  pricing?: {
    inputPerMillion: number;
    outputPerMillion: number;
  };
}

export const AI_MODELS: Record<string, ModelDefinition> = {
  "claude-sonnet-4-6": {
    id: "claude-sonnet-4-6",
    provider: "anthropic",
    displayName: "Claude Sonnet 4.6",
    streamMode: "append",
    supportsThinking: true,
    defaults: { temperature: 1, maxTokens: 16384, thinkingBudget: 10000 },
    pricing: { inputPerMillion: 3, outputPerMillion: 15 },
  },
  "mercury-2": {
    id: "mercury-2",
    provider: "inception",
    displayName: "Mercury 2",
    streamMode: "replace",
    defaults: { temperature: 0.7, maxTokens: 4096 },
  },
  "mercury-coder-small": {
    id: "mercury-coder-small",
    provider: "inception",
    displayName: "Mercury Coder",
    streamMode: "replace",
    defaults: { temperature: 0.3, maxTokens: 4096 },
  },
};

export function getModelDefinition(modelId: string): ModelDefinition {
  const model = AI_MODELS[modelId];
  if (!model) throw new Error(`Unknown AI model: "${modelId}"`);
  return model;
}
