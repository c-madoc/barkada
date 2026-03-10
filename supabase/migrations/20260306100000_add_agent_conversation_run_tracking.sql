-- Add run tracking for background execution & reconnection
ALTER TABLE agent_conversations
  ADD COLUMN active_run_id TEXT DEFAULT NULL,
  ADD COLUMN active_run_token TEXT DEFAULT NULL;

COMMENT ON COLUMN agent_conversations.active_run_id IS 'Trigger.dev run ID for in-progress agent task';
COMMENT ON COLUMN agent_conversations.active_run_token IS 'Public access token for subscribing to the active run';
