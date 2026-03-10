import type { AgentTool } from "./types";

const BLOCKED_STATEMENTS = ["DROP", "TRUNCATE", "ALTER", "CREATE", "GRANT", "REVOKE"];

export const mutateDatabaseTool: AgentTool = {
  name: "mutate_database",
  description:
    "Execute a write SQL statement (INSERT, UPDATE, DELETE). The user will be asked to confirm before execution. Always query the current state before mutating, and verify the result after. Include a clear explanation of what the change does and why.",
  parameters: {
    type: "object",
    properties: {
      sql: {
        type: "string",
        description: "The INSERT, UPDATE, or DELETE SQL statement to execute",
      },
      explanation: {
        type: "string",
        description: "A brief human-readable explanation of what this mutation does and why",
      },
    },
    required: ["sql", "explanation"],
  },
  requiresConfirmation: true,

  async execute(input, { supabase }) {
    const sql = (input.sql as string).trim();
    const upper = sql.toUpperCase();

    // Block dangerous statements
    for (const blocked of BLOCKED_STATEMENTS) {
      if (upper.startsWith(blocked)) {
        return {
          output: `Error: ${blocked} statements are not allowed. Only INSERT, UPDATE, and DELETE are permitted.`,
          isError: true,
        };
      }
    }

    // Must be INSERT, UPDATE, or DELETE
    if (!upper.startsWith("INSERT") && !upper.startsWith("UPDATE") && !upper.startsWith("DELETE")) {
      return {
        output: "Error: mutate_database only supports INSERT, UPDATE, and DELETE statements.",
        isError: true,
      };
    }

    const { data, error } = await supabase.rpc("agent_execute_mutate_sql", {
      sql_query: sql,
    });

    if (error) {
      return { output: `SQL Error: ${error.message}`, isError: true };
    }

    const result = data as { row_count: number };
    return {
      output: `Success: ${result.row_count} row(s) affected.`,
      isError: false,
    };
  },
};
