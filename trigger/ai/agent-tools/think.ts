import type { AgentTool } from "./types";

export const thinkTool: AgentTool = {
  name: "think",
  description:
    "Record your explicit reasoning without side effects. Use this between tool calls when you need to: analyze query results before responding, plan a multi-step operation, evaluate trade-offs between approaches, or debug an error before retrying. Your reasoning is shown to the user as a thinking step.",
  parameters: {
    type: "object",
    properties: {
      thought: {
        type: "string",
        description: "Your reasoning about the current situation",
      },
    },
    required: ["thought"],
  },
  requiresConfirmation: false,

  async execute(input) {
    const thought = input.thought as string;
    return { output: thought, isError: false };
  },
};
