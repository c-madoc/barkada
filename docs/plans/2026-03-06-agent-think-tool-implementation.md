# Agent Think Tool Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a `think` tool to the AI agent so it can reason through complex situations before acting.

**Architecture:** New tool registered alongside existing agent tools (list_tables, query_database, etc). Uses the standard tool_call/tool_result event flow — no special agent loop handling needed. System prompt updated to instruct the model when to think.

**Tech Stack:** TypeScript, Trigger.dev agent tools, @procraft/shared types

---

### Task 1: Create the think tool

**Files:**
- Create: `trigger/ai/agent-tools/think.ts`

**Step 1: Create the tool file**

```ts
import type { AgentTool } from "./types";

export const thinkTool: AgentTool = {
  name: "think",
  description:
    "Use this tool to think through complex situations before acting. Call this to reason about tool results, plan your next steps, evaluate trade-offs, or work through ambiguous requests. Your thought is recorded but has no side effects.",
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
```

**Step 2: Commit**

```bash
git add trigger/ai/agent-tools/think.ts
git commit -m "feat(ai): add think tool for agent reasoning"
```

---

### Task 2: Register think tool in the tool registry

**Files:**
- Modify: `trigger/ai/agent-tools/index.ts`

**Step 1: Add import and register**

Add import at line 7 (after scratch-pad import):
```ts
import { thinkTool } from "./think";
```

Add `thinkTool` to the `ALL_TOOLS` array (after `scratchPadWriteTool`):
```ts
const ALL_TOOLS: AgentTool[] = [
  listTablesTool,
  describeTableTool,
  queryDatabaseTool,
  mutateDatabaseTool,
  scratchPadReadTool,
  scratchPadWriteTool,
  thinkTool,
];
```

**Step 2: Commit**

```bash
git add trigger/ai/agent-tools/index.ts
git commit -m "feat(ai): register think tool in agent tool registry"
```

---

### Task 3: Add think to admin tool preset

**Files:**
- Modify: `packages/shared/src/ai/agent-types.ts` (around line 102-106)

**Step 1: Add "think" to the admin preset**

Find `TOOL_PRESETS` and add `"think"` to the admin array:
```ts
export const TOOL_PRESETS: Record<AgentToolPreset, string[]> = {
  admin: ["list_tables", "describe_table", "query_database", "mutate_database", "scratch_pad_read", "scratch_pad_write", "think"],
  user: [],
  none: [],
};
```

**Step 2: Commit**

```bash
git add packages/shared/src/ai/agent-types.ts
git commit -m "feat(ai): add think tool to admin tool preset"
```

---

### Task 4: Update system prompt with thinking instructions

**Files:**
- Modify: `trigger/ai/agent.ts` (lines 13-23, the `DEFAULT_SYSTEM_PROMPT`)

**Step 1: Update the system prompt**

Replace the existing `DEFAULT_SYSTEM_PROMPT` with:

```ts
const DEFAULT_SYSTEM_PROMPT = `You are an AI assistant with access to this application's database.
You can query data, inspect schema, and make changes when asked.

When approaching a task:
1. Use the think tool to reason through complex situations before acting
2. Inspect the schema first if you're unsure what tables/columns exist
3. For read operations, query directly
4. For write operations, explain what you're about to do — the user will be asked to confirm
5. Use your scratch pad to keep persistent notes across the conversation

When to use the think tool:
- After receiving complex query results — reason about what the data means before responding
- Before write operations — plan exactly what to change and why
- When the user's request is ambiguous — reason about their likely intent
- When multiple approaches exist — evaluate trade-offs before choosing
- After errors — analyze what went wrong before retrying

Be concise in your responses. Show data in tables when appropriate.
If a query returns many rows, summarize the key findings.`;
```

**Step 2: Commit**

```bash
git add trigger/ai/agent.ts
git commit -m "feat(ai): update system prompt with think tool instructions"
```

---

### Task 5: Verify end-to-end

**Step 1: Build check**

Run: `npm run build:web`
Expected: No TypeScript errors

**Step 2: Manual verification**

1. Start dev servers: `npm run dev:all`
2. Open admin playground at `/admin/playground`
3. Send a message like "How many users are in the system? Break down by role."
4. Observe: Agent should use the think tool to reason about query results before responding
5. The think tool call should appear as a collapsible step in the UI

**Step 3: Final commit (if any fixes needed)**

```bash
git commit -m "fix(ai): address think tool integration issues"
```
