# API Documentation

## 1. Overview

The MediCore API is a RESTful service that uses JSON for requests and responses. All endpoints (except `/auth`) require a valid JWT Bearer token.

**Base URL:** `http://localhost:5000/api/v1`

## 2. Standard Response Format

### Success
```json
{
  "status": "success",
  "data": { ... },
  "request_id": "uuid-v4"
}
```

### Error
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": {}
  },
  "request_id": "uuid-v4"
}
```

## 3. Core Endpoints

### 3.1 Authentication
- `POST /auth/register`: Create a new user.
- `POST /auth/login`: Get access/refresh tokens.
- `POST /auth/refresh`: Rotate tokens.
- `POST /auth/logout`: Revoke refresh token.

### 3.2 Patients
- `GET /patients`: List patients (paginated, filtered by RBAC).
- `POST /patients`: Register new patient.
- `GET /patients/:id`: Detailed patient profile.
- `GET /patients/:id/history`: Clinical history (Requires consent).

### 3.3 Appointments
- `GET /appointments`: List appointments.
- `POST /appointments`: Schedule (Requires `idempotency_key`).
- `PUT /appointments/:id`: Update status.

### 3.4 Clinical (Doctors/Nurses)
- `POST /encounters`: Create clinical visit record.
- `GET /encounters/:id`: View encounter details.
- `POST /prescriptions`: Issue medication.

### 3.5 AI & Analytics
- `POST /ai/insights`: Get AI analysis for a patient.
- `GET /analytics/overview`: Operational stats (Admin only).

## 4. Header Requirements

- `Authorization: Bearer <token>`
- `Content-Type: application/json`
- `X-Request-Id`: Optional (System will generate if missing).
- `Idempotency-Key`: Required for state-changing operations.

## 5. OpenAPI Specification

Full spec is available in `backend/openapi.yaml`.

---
Co-Authored-By: Claude Code <noreply@anthropic.com>
🤖 Generated with [Claude Code](https://claude.com/claude-code)
