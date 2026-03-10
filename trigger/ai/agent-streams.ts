import { streams } from "@trigger.dev/sdk";

/**
 * Realtime stream for agent events.
 * Events are JSON-stringified AgentEvent objects.
 */
export const agentEventStream = streams.define<string>({
  id: "agent-events",
});
