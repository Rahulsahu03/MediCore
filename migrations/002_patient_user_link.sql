CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_index idx
    JOIN pg_attribute attr
      ON attr.attrelid = idx.indrelid
     AND attr.attnum = idx.indkey[0]
    WHERE idx.indrelid = 'patients'::regclass
      AND idx.indisunique
      AND idx.indnatts = 1
      AND attr.attname = 'user_id'
  ) THEN
    CREATE UNIQUE INDEX idx_patients_user_id
      ON patients(user_id)
      WHERE user_id IS NOT NULL;
  END IF;
END
$$;
