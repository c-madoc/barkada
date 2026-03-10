import { task } from "@trigger.dev/sdk";
import type { AITaskPayload } from "@procraft/shared";
import { getModelDefinition } from "@procraft/shared";
import { initProviders, getProviderForModel } from "./registry";
import { logUsage } from "./usage";

export const aiComplete = task({
  id: "ai-complete",
  retry: { maxAttempts: 3, factor: 2, minTimeoutInMs: 1000 },
  run: async (payload: AITaskPayload) => {
    initProviders();

    const modelDef = getModelDefinition(payload.model);
    const provider = getProviderForModel(payload.model);

    const result = await provider.complete({
      model: payload.model,
      messages: payload.messages,
      temperature: payload.temperature ?? modelDef.defaults.temperature,
      maxTokens: payload.maxTokens ?? modelDef.defaults.maxTokens,
      systemPrompt: payload.systemPrompt,
    });

    if (payload.userId) {
      await logUsage(payload.userId, result.usage);
    }

    return result;
  },
});
