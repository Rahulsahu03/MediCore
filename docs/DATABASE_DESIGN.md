# Database Design Documentation

## 1. Schema Overview

MediCore uses PostgreSQL 15 as the primary relational database. The schema is designed for high data integrity, auditability, and efficient clinical data retrieval.

## 2. Entity Relationship Diagram (Conceptual)

- **Users:** Authentication and profile info.
- **Patients:** Core demographic and clinical identifiers.
- **Providers:** Doctor/Nurse specific data linked to Users.
- **Departments:** Hospital organizational units.
- **Appointments:** Scheduling with GiST exclusion constraints.
- **Encounters:** Clinical visits linking Patients, Providers, and Locations.
- **Diagnoses/Prescriptions:** Linked to Encounters and Patients.
- **Billing:** Invoices and payments.
- **Consents:** Patient-granted access permissions.
- **Audit Logs:** Immutable record of system changes.

## 3. Core Tables

### 3.1 `appointments`
Used for scheduling with overlap prevention.
- `id` (UUID, PK)
- `patient_id` (FK)
- `provider_id` (FK)
- `scheduled_range` (TSTZRANGE) - Used for GiST exclusion.
- `status` (Enum: scheduled, completed, cancelled)
- `idempotency_key` (Unique String)

### 3.2 `clinical_records` (Encounters, Diagnoses)
- `patient_id` (FK, Indexed)
- `data` (JSONB) - For flexible medical data storage.
- `created_at` (Timestamp)

### 3.3 `consents`
- `patient_id` (FK)
- `consent_type` (Enum: clinical_access, research, marketing)
- `status` (Boolean)
- `expires_at` (Timestamp)

## 4. Performance Optimizations

- **B-Tree Indexes:** On all Foreign Keys and frequently queried fields (email, phone).
- **GiST Index:** On `appointments(scheduled_range)` to prevent double-booking at the database level.
- **JSONB Indexing:** GIN indexes on common fields within JSONB clinical data.

## 5. Security & Compliance

- **Advisory Locks:** Used for custom transactional logic in Node.js.
- **Soft Deletes:** Critical records use `deleted_at` instead of hard deletion for audit purposes.
- **Encryption:** Sensitive patient identifiers are hashed or encrypted at the application layer before storage (Implementation pending for Phase 2b).

---
Co-Authored-By: Claude Code <noreply@anthropic.com>
🤖 Generated with [Claude Code](https://claude.com/claude-code)
