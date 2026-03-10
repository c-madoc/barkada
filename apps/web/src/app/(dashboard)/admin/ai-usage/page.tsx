import { getAIUsageData } from "@/features/ai/admin-queries";
import { AIUsageDashboard } from "@/features/ai/components/ai-usage-dashboard";

export default async function AdminAIUsagePage() {
  const { summary, dailyData, byModel, byUser } =
    await getAIUsageData("30d");

  return (
    <AIUsageDashboard
      initialSummary={summary}
      initialDailyData={dailyData}
      initialByModel={byModel}
      initialByUser={byUser}
    />
  );
}
