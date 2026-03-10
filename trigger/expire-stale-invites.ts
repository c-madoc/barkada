import { schedules, logger } from "@trigger.dev/sdk";
import { createClient } from "@supabase/supabase-js";

// Use service role key for server-side operations
const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export const expireStaleInvitesTask = schedules.task({
  id: "expire-stale-invites",
  cron: "0 3 * * *", // Daily at 3 AM UTC
  run: async () => {
    const { data, error } = await supabase
      .from("invites")
      .update({ status: "expired" })
      .eq("status", "pending")
      .lt("expires_at", new Date().toISOString())
      .select("id");

    if (error) {
      logger.error("Failed to expire stale invites", { error });
      throw new Error(`Failed to expire invites: ${error.message}`);
    }

    const count = data?.length ?? 0;
    logger.info("Expired stale invites", { count });
    return { expired: count };
  },
});
