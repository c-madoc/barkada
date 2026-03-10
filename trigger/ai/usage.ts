import { createClient } from "@supabase/supabase-js";
import { AI_MODELS, type AIUsageInfo } from "@procraft/shared";

export async function logUsage(
  userId: string,
  usage: AIUsageInfo
): Promise<void> {
  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const modelDef = AI_MODELS[usage.model];
  const estimatedCost =
    modelDef?.pricing && usage.inputTokens != null && usage.outputTokens != null
      ? (usage.inputTokens * modelDef.pricing.inputPerMillion +
          usage.outputTokens * modelDef.pricing.outputPerMillion) /
        1_000_000
      : null;

  const { error } = await supabase.from("ai_usage_log").insert({
    user_id: userId,
    provider: usage.provider,
    model: usage.model,
    input_tokens: usage.inputTokens,
    output_tokens: usage.outputTokens,
    estimated_cost: estimatedCost,
  });

  if (error) {
    console.error("Failed to log AI usage:", error);
  }
}
