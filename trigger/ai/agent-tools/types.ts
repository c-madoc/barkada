import type { SupabaseClient } from "@supabase/supabase-js";
import type { AgentToolSchema } from "@procraft/shared";

export interface ToolContext {
  userId: string;
  conversationId: string;
  supabase: SupabaseClient;
  /** Mutable scratch pad — tools can read/write this */
  scratchPad: string;
  onScratchPadUpdate: (content: string) => void;
}

export interface ToolResult {
  output: string;
  isError: boolean;
}

export interface AgentTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  requiresConfirmation: boolean;
  execute: (input: Record<string, unknown>, context: ToolContext) => Promise<ToolResult>;
}

export function toolToSchema(tool: AgentTool): AgentToolSchema {
  return {
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  };
}
