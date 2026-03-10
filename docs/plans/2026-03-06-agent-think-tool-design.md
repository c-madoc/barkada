# Agent Think Tool Design

## Overview

Add a `think` tool to the AI agent system that gives the model a dedicated space for ephemeral, in-the-moment reasoning during multi-step tool chains. This improves decision quality by letting the model pause and reason about tool results before acting.

## Motivation

Anthropic's research shows a 54% relative improvement on complex agent benchmarks when using a think tool. The pattern is especially valuable for:
- Processing complex query results before deciding next steps
- Planning mutations before executing them
- Disambiguating user intent when requests are unclear
- Evaluating trade-offs between multiple approaches

## Design

### Think Tool vs Scratch Pad

| | Think Tool | Scratch Pad |
|---|---|---|
| Purpose | Ephemeral per-step reasoning | Persistent working memory |
| Persistence | Stored as DB message but not reused | Stored on conversation, reused across turns |
| Side effects | None — returns thought as acknowledgment | Updates conversation scratch_pad field |
| Example | "These 47 rows have 3 relevant ones..." | "Table X has columns A, B, C" |

Both tools remain available. They solve different problems.

### Tool Specification

- **Name:** `think`
- **Parameter:** `thought` (string) — the model's reasoning
- **Returns:** The thought back as acknowledgment
- **Confirmation:** Not required
- **Preset:** `admin` only

### Event Flow

```
Model calls think tool
  -> Agent loop receives tool_call event
  -> Executes think tool (returns thought as output)
  -> Emits tool_call + tool_result events to UI
  -> UI renders as collapsible "Thinking..." step with brain icon
  -> Persisted to agent_messages as tool_call + tool_result
```

Note: This uses the standard tool_call/tool_result flow, not the existing `thinking` event type (which is reserved for Claude's native extended thinking feature).

### System Prompt

Update DEFAULT_SYSTEM_PROMPT to instruct the model when to use the think tool:
- After receiving complex tool results
- Before write operations
- When the user's request is ambiguous
- When multiple approaches exist

### Existing Infrastructure (no changes needed)

- AgentStep UI component (collapsible steps)
- Agent loop tool execution flow
- DB persistence of tool calls/results
- Chat reducer for tool_call/tool_result events
- agentMessagesToChat for history display

### Changes Required

1. **New:** `trigger/ai/agent-tools/think.ts` — tool implementation
2. **Edit:** `trigger/ai/agent-tools/index.ts` — register in ALL_TOOLS
3. **Edit:** `packages/shared/src/ai/agent-types.ts` — add to admin TOOL_PRESETS
4. **Edit:** `trigger/ai/agent.ts` — update DEFAULT_SYSTEM_PROMPT
