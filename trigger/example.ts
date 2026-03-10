import { task, logger } from "@trigger.dev/sdk";

export const helloWorldTask = task({
  id: "hello-world",
  maxDuration: 30,
  run: async (payload: { name: string }) => {
    logger.info("Hello from Trigger.dev!", { name: payload.name });
    return { message: `Hello, ${payload.name}!` };
  },
});
