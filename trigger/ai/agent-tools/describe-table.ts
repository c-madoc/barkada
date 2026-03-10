import type { AgentTool } from "./types";

export const describeTableTool: AgentTool = {
  name: "describe_table",
  description:
    "Show the columns, data types, and constraints for a specific table. Use this before querying a table you haven't inspected yet. Don't guess at column names — always describe first if unsure.",
  parameters: {
    type: "object",
    properties: {
      table_name: {
        type: "string",
        description: "Name of the table to describe (e.g., 'profiles', 'notifications')",
      },
    },
    required: ["table_name"],
  },
  requiresConfirmation: false,

  async execute(input, { supabase }) {
    const tableName = input.table_name as string;

    // Validate table name to prevent injection (only alphanumeric + underscore)
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(tableName)) {
      return { output: "Error: Invalid table name", isError: true };
    }

    const { data, error } = await supabase.rpc("agent_execute_readonly_sql", {
      sql_query: `
        SELECT
          c.column_name,
          c.data_type,
          c.is_nullable,
          c.column_default,
          CASE WHEN pk.column_name IS NOT NULL THEN 'YES' ELSE 'NO' END as is_primary_key
        FROM information_schema.columns c
        LEFT JOIN (
          SELECT kcu.column_name
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage kcu
            ON tc.constraint_name = kcu.constraint_name
          WHERE tc.table_name = '${tableName}'
            AND tc.table_schema = 'public'
            AND tc.constraint_type = 'PRIMARY KEY'
        ) pk ON c.column_name = pk.column_name
        WHERE c.table_name = '${tableName}'
          AND c.table_schema = 'public'
        ORDER BY c.ordinal_position
      `,
    });

    if (error) {
      return { output: `Error: ${error.message}`, isError: true };
    }

    const rows = (data as { rows: any[] }).rows;
    if (rows.length === 0) {
      return { output: `Table '${tableName}' not found or has no columns.`, isError: false };
    }

    const header = "column_name | data_type | nullable | default | pk";
    const separator = "--- | --- | --- | --- | ---";
    const lines = rows.map(
      (r: any) =>
        `${r.column_name} | ${r.data_type} | ${r.is_nullable} | ${r.column_default ?? "null"} | ${r.is_primary_key}`
    );

    return {
      output: `Table: ${tableName}\n\n${header}\n${separator}\n${lines.join("\n")}`,
      isError: false,
    };
  },
};
