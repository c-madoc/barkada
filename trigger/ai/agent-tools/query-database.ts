import type { AgentTool } from "./types";

const MAX_ROWS = 100;

export const queryDatabaseTool: AgentTool = {
  name: "query_database",
  description:
    "Execute a read-only SQL query (SELECT/WITH only). Returns up to 100 rows. Use WHERE clauses when looking for specific records. Use SQL aggregation (COUNT, SUM, AVG, GROUP BY) for summary questions rather than fetching all rows. For data from multiple tables, use JOINs in a single query rather than multiple separate queries.",
  parameters: {
    type: "object",
    properties: {
      sql: {
        type: "string",
        description: "The SELECT SQL query to execute",
      },
    },
    required: ["sql"],
  },
  requiresConfirmation: false,

  async execute(input, { supabase }) {
    const sql = (input.sql as string).trim();

    // Basic validation: must start with SELECT (or WITH for CTEs)
    const upper = sql.toUpperCase();
    if (!upper.startsWith("SELECT") && !upper.startsWith("WITH")) {
      return {
        output: "Error: query_database only supports SELECT queries. Use mutate_database for INSERT/UPDATE/DELETE.",
        isError: true,
      };
    }

    // Add LIMIT if not present
    const limitedSql = upper.includes("LIMIT") ? sql : `${sql} LIMIT ${MAX_ROWS}`;

    const { data, error } = await supabase.rpc("agent_execute_readonly_sql", {
      sql_query: limitedSql,
    });

    if (error) {
      return { output: `SQL Error: ${error.message}`, isError: true };
    }

    const result = data as { rows: any[]; row_count: number };
    if (result.rows.length === 0) {
      return { output: "Query returned 0 rows.", isError: false };
    }

    return {
      output: JSON.stringify(result.rows, null, 2) +
        (result.row_count >= MAX_ROWS ? `\n\n(Limited to ${MAX_ROWS} rows)` : ""),
      isError: false,
    };
  },
};
