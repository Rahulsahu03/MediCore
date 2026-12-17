DELETE FROM refresh_tokens older
USING refresh_tokens newer
WHERE older.user_id = newer.user_id
  AND (
    older.created_at < newer.created_at
    OR (older.created_at = newer.created_at AND older.id < newer.id)
  );

DROP INDEX IF EXISTS idx_refresh_tokens_user;

CREATE UNIQUE INDEX idx_refresh_tokens_user
  ON refresh_tokens(user_id);
