import type { AgentTool } from "./types";

export const listTablesTool: AgentTool = {
  name: "list_tables",
  description:
    "List all tables in the database. Use this as your first step when you don't know what tables exist. You only need to call this once per conversation — remember the results in your scratch pad or context.",
  parameters: {
    type: "object",
    properties: {},
    required: [],
  },
  requiresConfirmation: false,

  async execute(_input, { supabase }) {
    const { data, error } = await supabase.rpc("agent_execute_readonly_sql", {
      sql_query:
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name",
    });

    if (error) {
      return { output: `Error: ${error.message}`, isError: true };
    }

    const tables = (data as { rows: any[] }).rows.map((r: any) => r.table_name);
    return { output: `Tables in public schema:\n${tables.join("\n")}`, isError: false };
  },
};
