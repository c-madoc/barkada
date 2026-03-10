# Shared Package (`@procraft/shared`)

## Purpose

Code shared between the web and mobile apps. Import as `@procraft/shared`.

## What belongs here

- Supabase generated database types
- Shared TypeScript interfaces
- Constants (APP_NAME, feature flags)
- Validation schemas (Zod, when added)
- Utility functions used by both apps

## What does NOT belong here

- UI components (React DOM and React Native are incompatible)
- Platform-specific code (cookies, AsyncStorage, etc.)
- App-specific business logic
- Anything only one app uses

## Notification Types

Shared notification types used by both web and mobile:
- `NotificationType` — union: `"admin" | "security" | "social" | "system"`
- `Notification` — full notification record from the `notifications` table
- `PushToken` — push token record from the `push_tokens` table

## Invite Types

Shared invite types used by both web and mobile:
- `InviteStatus` — union: `"pending" | "accepted" | "revoked" | "expired"`
- `Invite` — full invite record from the `invites` table

## AI Types

`src/ai/` contains types and model configuration for the centralized AI layer:

- `types.ts` — Core interfaces: `AIMessage`, `AIStreamChunk`, `AIProvider`, `AITaskPayload`, `AICompletionResult`
- `config.ts` — `AI_MODELS` registry with model definitions, defaults, and pricing. `getModelDefinition()` helper
- No runtime dependencies — safe for both web and mobile import
- Provider implementations live in `trigger/ai/providers/` (Node.js only, not in this package)

## Convention

Export everything from `src/index.ts`. Keep the barrel export updated.
