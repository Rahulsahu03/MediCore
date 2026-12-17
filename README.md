# MediCore Hospital Management Platform

MediCore is a hospital-management application project for patient, appointment, provider, billing, and laboratory workflows. Its AI assistant is optional workflow support, not clinical decision support.

## 🚀 Overview

MediCore provides a robust suite of tools for managing patients, appointments, providers, departments, billing, and lab results. It is built with a modern tech stack, focusing on security, performance, and scalability.

### Key Features

- **RBAC (Role-Based Access Control):** Seven implemented roles: patient, receptionist, doctor, nurse, laboratory technician, billing officer, and hospital administrator.
- **Demo Role Accounts:** The public demo buttons sign in to shared role accounts using `DemoPass123!`. Anyone can access every demo role, including hospital administrator, and modify the shared demo database. Use synthetic data only; never store real patient data in this demo deployment.
- **Patient Management:** Comprehensive patient records, history, and consent tracking.
- **Appointment Scheduling:** Conflict-prevention logic, idempotency, and automated status tracking.
- **AI Workflow Assistant:** Optional mock-by-default assistant; it does not diagnose, recommend treatment, or modify records. Patient context requires server-side access and consent checks.
- **Analytics Service:** Dedicated Python FastAPI service for complex healthcare trends and operational analytics.
- **Audit Logging:** Detailed tracking of all sensitive operations for compliance.
- **Security-First:** JWT with rotation, record-level authorization, and encrypted data handling.

## 🛠 Tech Stack

- **Frontend:** [Next.js](frontend/), React, Tailwind CSS.
- **Backend:** [Node.js / Express](backend/), PostgreSQL, Winston Logging. Redis is reserved for future cache integration.
- **Analytics:** [Python / FastAPI](python-service/), Pydantic, Pytest.
- **Infrastructure:** Docker, Docker Compose, Next.js server, PostgreSQL, and FastAPI.
- **CI/CD:** GitHub Actions.

## 🏁 Getting Started

### Prerequisites

- Node.js >= 20.x
- Python >= 3.11
- PostgreSQL (or Docker). Redis is not currently required by the API; pgvector is optional for core workflows.

### Local Setup

1. **Clone the repository:**
   ```bash
   git clone <repo-url>
   cd tayana-03
   ```

2. **Environment Variables:** copy `.env.example` to `.env` and set unique
   `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `SEED_ADMIN_EMAIL`, and
   `SEED_ADMIN_PASSWORD` values. In PowerShell:
   ```bash
   Copy-Item .env.example .env
   ```

3. **Start all services:**
   ```bash
   docker compose up --build -d
   ```

   The backend applies migrations and creates the configured administrator
   before accepting traffic. PostgreSQL and Redis ports are bound to localhost
   only. Open the frontend at `http://localhost:3000`.

### Local development without Docker

Install PostgreSQL (pgvector is optional for the current core workflows; without it, embedding storage falls back to a real array and vector search is unavailable), then configure
`DATABASE_URL` and the required secrets in `.env`. Redis is included in Docker Compose but is not currently used by the API. Run each service
in a separate terminal:

1. **Backend and database setup:**
   ```bash
   cd backend
   npm install
   npm run migrate
   npm run seed
   npm run dev
   ```

2. **Frontend:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

3. **Python analytics service:**
   ```bash
   cd python-service
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```

## 📚 Documentation

Detailed documentation is available in the `docs/` directory:

- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)
- [Architecture & Tech Stack](docs/ARCHITECTURE.md)
- [Database Design](docs/DATABASE_DESIGN.md)
- [Security Strategy](docs/SECURITY.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [AI Agent Documentation](docs/AI_AGENT_DOCUMENTATION.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Project Audit](docs/PROJECT_AUDIT.md)
- [Test Report](docs/TEST_REPORT.md)

## 🧪 Testing

- **Backend:** `cd backend && npm test`
- **Python Service:** `cd python-service && pytest`
- **Frontend:** `cd frontend && npm run build` (Typecheck + Build)

## Current limitations

- Core database-backed workflows use PostgreSQL; pgvector is optional, and Redis is not currently used by the API. Migrations 001–008, seeding, authentication, provider availability, appointment booking, and persistent AI conversations were verified against a local PostgreSQL 15 UTF-8 database. Docker deployment and upgrades against an existing database still need environment-specific verification.
- The FHIR and notification routes are synthetic local sandbox features only; they do not connect to external systems or send messages.
- Weekly provider availability, timezone-aware slots, tenant-scoped waitlist requests, staff contact/book actions, and matching against an actual scheduled appointment are implemented. Automatic matching and outbound notifications are not implemented.
- Assistant conversations and feedback are persisted in PostgreSQL, scoped to the owning user and tenant, and expire after 30 minutes of inactivity. Patient-scoped conversation history is removed when its patient record is deleted. A backend cleanup worker purges expired history every minute; owner-scoped reads also remove expired rows. The default mock provider is deterministic; configuring an external compatible provider requires patient consent for patient context.
- Dashboard operational cards use live, role- and tenant-scoped database aggregates for patients, appointments, providers, and billing. The separate FastAPI analytics summary still displays clearly labeled synthetic samples, not live hospital metrics; deployment and end-to-end integration need environment-specific verification.
- Docker Compose configuration externalizes database passwords and database/runtime services are configured with health checks. Docker Desktop was installed locally, but Docker engine startup still requires the Windows WSL/VirtualMachinePlatform prerequisites and a Windows restart; container image/stack execution remains pending that host setup.
- Render Blueprint: `render.yaml` defines backend, frontend, and analytics services on free plans with health checks. It reuses an existing PostgreSQL database; set the API's `DATABASE_URL` in the Render dashboard without committing the connection string. Free web services may spin down when idle, and the free database has limited retention and availability; this setup is not for persistent production data. Demo accounts are enabled with a shared public password, including a hospital-administrator role; use synthetic data only. The initial Blueprint setup prompts for the administrator email and generates an administrator password and JWT secrets. Set the frontend's actual Render URL in the backend `CORS_ORIGINS` environment variable if its generated service name differs.

---
Co-Authored-By: Claude Code <noreply@anthropic.com>
🤖 Generated with [Claude Code](https://claude.com/claude-code)
