ALTER TABLE ai_conversations
  ADD COLUMN scope_id UUID REFERENCES patients(id) ON DELETE CASCADE,
  ADD COLUMN expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 minutes'),
  ADD COLUMN feedback_helpful BOOLEAN,
  ADD COLUMN feedback_correction TEXT
    CHECK (feedback_correction IS NULL OR char_length(feedback_correction) <= 1000);

ALTER TABLE ai_messages
  ADD COLUMN message_index BIGINT;

WITH ranked_messages AS (
  SELECT id, row_number() OVER (
    PARTITION BY conversation_id ORDER BY created_at, id
  ) AS message_index
  FROM ai_messages
)
UPDATE ai_messages message
SET message_index = ranked_messages.message_index
FROM ranked_messages
WHERE message.id = ranked_messages.id;

ALTER TABLE ai_messages
  ALTER COLUMN message_index SET NOT NULL;

CREATE UNIQUE INDEX idx_ai_messages_conversation_message_index
  ON ai_messages (conversation_id, message_index);

CREATE INDEX idx_ai_conversations_owner_updated
  ON ai_conversations (tenant_id, user_id, updated_at DESC);

CREATE INDEX idx_ai_conversations_expires_at
  ON ai_conversations (expires_at);
