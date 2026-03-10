import type { AIProvider, AIProviderName } from "@procraft/shared";
import { getModelDefinition } from "@procraft/shared";

const providers = new Map<AIProviderName, AIProvider>();

export function registerProvider(provider: AIProvider): void {
  providers.set(provider.name, provider);
}

export function getProvider(providerName: AIProviderName): AIProvider {
  const provider = providers.get(providerName);
  if (!provider) {
    throw new Error(
      `AI provider "${providerName}" not registered. Check that the API key env var is set.`
    );
  }
  return provider;
}

export function getProviderForModel(modelId: string): AIProvider {
  const model = getModelDefinition(modelId);
  return getProvider(model.provider);
}

/** Call once at task startup to register all available providers */
export function initProviders(): void {
  // Lazy import to avoid loading SDKs when not needed
  if (process.env.ANTHROPIC_API_KEY && !providers.has("anthropic")) {
    const { createAnthropicProvider } = require("./providers/anthropic");
    registerProvider(createAnthropicProvider(process.env.ANTHROPIC_API_KEY));
  }
  if (process.env.INCEPTION_API_KEY && !providers.has("inception")) {
    const { createInceptionProvider } = require("./providers/inception");
    registerProvider(createInceptionProvider(process.env.INCEPTION_API_KEY));
  }
}
