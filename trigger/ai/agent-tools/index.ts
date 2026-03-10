import type { AgentTool } from "./types";
import { toolToSchema } from "./types";
import { listTablesTool } from "./list-tables";
import { describeTableTool } from "./describe-table";
import { queryDatabaseTool } from "./query-database";
import { mutateDatabaseTool } from "./mutate-database";
import { scratchPadReadTool, scratchPadWriteTool } from "./scratch-pad";
import { thinkTool } from "./think";
import type { AgentToolSchema } from "@procraft/shared";

export type { AgentTool, ToolContext, ToolResult } from "./types";

const ALL_TOOLS: AgentTool[] = [
  listTablesTool,
  describeTableTool,
  queryDatabaseTool,
  mutateDatabaseTool,
  scratchPadReadTool,
  scratchPadWriteTool,
  thinkTool,
];

const toolMap = new Map<string, AgentTool>(ALL_TOOLS.map((t) => [t.name, t]));

export function getTools(): AgentTool[] {
  return ALL_TOOLS;
}

export function getTool(name: string): AgentTool | undefined {
  return toolMap.get(name);
}

export function getToolSchemas(): AgentToolSchema[] {
  return ALL_TOOLS.map(toolToSchema);
}

export function getFilteredToolSchemas(enabledTools: string[]): AgentToolSchema[] {
  if (enabledTools.length === 0) return [];
  return ALL_TOOLS.filter((t) => enabledTools.includes(t.name)).map(toolToSchema);
}
