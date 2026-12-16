# Security Strategy & Implementation

## 1. Authentication

- **JWT (JSON Web Tokens):**
  - **Access Tokens:** 15-minute expiry, stateless.
  - **Refresh Tokens:** 7-day expiry, stored in DB for revocation.
  - **Rotation:** Refreshing an access token also rotates the refresh token.
- **Password Hashing:** Argon2id or Bcrypt (Cost: 12).

## 2. Authorization (RBAC + Resource Level)

### 2.1 Role-Based Access Control (RBAC)
7 standard roles implemented:
1. `super_admin`: Full system access.
2. `hospital_administrator`: Departmental and staff management.
3. `doctor`: Clinical access to assigned/consented patients.
4. `nurse`: Clinical observation and vitals.
5. `receptionist`: Scheduling and patient registration.
6. `billing_clerk`: Invoices and financial data.
7. `pharmacist`: Medication and prescription management.

### 2.2 Record-Level Authorization
- Users can only access resources they "own" or have been granted access to.
- Doctors can only view patient records if they have an active encounter or explicit `clinical_access` consent.

## 3. Data Protection

- **Consent Management:** Patient-driven data sharing. No clinical data is returned unless a valid consent record exists or an emergency flag is set.
- **SQL Injection:** 100% usage of parameterized queries via `node-postgres`.
- **XSS/CSRF:**
  - `Helmet.js` for security headers.
  - `CORS` restricted to authorized domains.
  - Cookies (if used) are `HttpOnly`, `Secure`, and `SameSite=Strict`.

## 4. API Security

- **Rate Limiting:** Implemented at the Nginx level (100 req/min per IP).
- **Idempotency:** `Idempotency-Key` header required for POST/PUT on critical endpoints (Appointments, Billing).
- **Request Validation:** Strict Zod schemas for all inputs.

## 5. Auditing & Monitoring

- **Structured Logging:** Every security event (login, failed auth, data access) is logged with Winston.
- **Correlation IDs:** `X-Request-Id` tracks a request across all services.
- **Tamper Evidence:** Database audit table records `old_value` and `new_value` for critical table updates.

---
Co-Authored-By: Claude Code <noreply@anthropic.com>
🤖 Generated with [Claude Code](https://claude.com/claude-code)
