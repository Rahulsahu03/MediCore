ALTER TABLE providers
  ADD COLUMN availability_required BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE provider_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  timezone VARCHAR(64) NOT NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_time > start_time),
  UNIQUE (tenant_id, provider_id, day_of_week, start_time, end_time)
);

CREATE INDEX idx_provider_availability_lookup
  ON provider_availability (tenant_id, provider_id, day_of_week);

CREATE TABLE appointment_waitlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  provider_id UUID REFERENCES providers(id) ON DELETE SET NULL,
  appointment_type VARCHAR(50) NOT NULL,
  requested_date DATE NOT NULL,
  time_preference VARCHAR(16) NOT NULL DEFAULT 'any'
    CHECK (time_preference IN ('any', 'morning', 'afternoon', 'evening')),
  status VARCHAR(16) NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'contacted', 'booked', 'cancelled')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_appointment_waitlist_tenant_status
  ON appointment_waitlist (tenant_id, status, requested_date);
