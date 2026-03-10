import { task } from "@trigger.dev/sdk";
import type { AITaskPayload } from "@procraft/shared";
import { getModelDefinition } from "@procraft/shared";
import { initProviders, getProviderForModel } from "./registry";
import { logUsage } from "./usage";
import { aiOutputStream } from "./streams";

export const aiStream = task({
  id: "ai-stream",
  run: async (payload: AITaskPayload) => {
    initProviders();

    const modelDef = getModelDefinition(payload.model);
    const provider = getProviderForModel(payload.model);
    const isReplace = modelDef.streamMode === "replace";

    const stream = provider.stream({
      model: payload.model,
      messages: payload.messages,
      temperature: payload.temperature ?? modelDef.defaults.temperature,
      maxTokens: payload.maxTokens ?? modelDef.defaults.maxTokens,
      systemPrompt: payload.systemPrompt,
    });

    // Track final content so the run output can serve as a fallback
    // if the client misses the last stream parts.
    let finalContent = "";

    for await (const chunk of stream) {
      aiOutputStream.append(JSON.stringify(chunk));

      if (chunk.content) {
        finalContent = isReplace ? chunk.content : finalContent + chunk.content;
      }

      if (chunk.done && chunk.usage && payload.userId) {
        await logUsage(payload.userId, chunk.usage);
      }
    }

    return { finalContent };
  },
});
