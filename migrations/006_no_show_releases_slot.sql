ALTER TABLE appointments
  DROP CONSTRAINT IF EXISTS appointments_no_overlap;

ALTER TABLE appointments
  ADD CONSTRAINT appointments_no_overlap
  EXCLUDE USING gist (
    provider_id WITH =,
    tstzrange(
      scheduled_at,
      to_timestamp(
        extract(epoch FROM (scheduled_at - TIMESTAMPTZ '1970-01-01 00:00:00+00'))
        + duration_minutes * 60
      )
    ) WITH &&
  )
  WHERE (status NOT IN ('cancelled', 'no_show'));
