import type { AgentTool } from "./types";

export const scratchPadReadTool: AgentTool = {
  name: "scratch_pad_read",
  description:
    "Read your current scratch pad notes. Use this to review tables you've explored, key findings, and multi-step plans you've saved.",
  parameters: {
    type: "object",
    properties: {},
    required: [],
  },
  requiresConfirmation: false,

  async execute(_input, context) {
    if (!context.scratchPad) {
      return { output: "(Scratch pad is empty)", isError: false };
    }
    return { output: context.scratchPad, isError: false };
  },
};

export const scratchPadWriteTool: AgentTool = {
  name: "scratch_pad_write",
  description:
    "Save notes to your persistent scratch pad. Use this to track: tables you've explored and their schemas, key data findings, multi-step plans. The scratch pad persists across the conversation, so write anything you'll need to reference later.",
  parameters: {
    type: "object",
    properties: {
      content: {
        type: "string",
        description: "The content to write to the scratch pad (overwrites existing content)",
      },
    },
    required: ["content"],
  },
  requiresConfirmation: false,

  async execute(input, context) {
    const content = input.content as string;
    context.onScratchPadUpdate(content);
    return { output: "Scratch pad updated.", isError: false };
  },
};
