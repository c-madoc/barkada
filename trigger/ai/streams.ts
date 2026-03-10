import { streams } from "@trigger.dev/sdk";

/**
 * Realtime stream for AI output.
 * Chunks are JSON-stringified AIStreamChunk objects because the Trigger.dev
 * SDK's appendToStream doesn't auto-serialize object bodies.
 */
export const aiOutputStream = streams.define<string>({
  id: "ai-output",
});
