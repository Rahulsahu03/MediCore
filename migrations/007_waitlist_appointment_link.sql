ALTER TABLE appointment_waitlist
  ADD COLUMN appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL;

CREATE INDEX idx_appointment_waitlist_appointment
  ON appointment_waitlist (appointment_id)
  WHERE appointment_id IS NOT NULL;
