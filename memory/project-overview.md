---
name: project-overview
description: MediCore project goals, tech stack, and current state
metadata:
  type: project
---

# MediCore Project Overview

**Goal:** Build a complete Hospital, Appointment & Patient Care Management Platform satisfying 15 mandatory assessments + AI extensions.

**Status:** Repository initialized (git init done), workspace was empty (only `tayana 3.pdf` brief present). Building from scratch.

**Tech stack:**
- Frontend: Next.js App Router, TypeScript, Tailwind CSS
- Backend: Node.js, Express.js, REST APIs, modular service architecture
- Python service: Python 3.15, FastAPI, Pydantic, pytest
- Database: PostgreSQL (system of record), migrations, seeds
- Caching/jobs: Redis, BullMQ / Python job mechanism
- Auth: JWT, refresh/revocation, RBAC, resource-level authorization
- Testing: Jest/Vitest, React Testing Library, Supertest, pytest, HTTPX, Playwright
- DevOps: Docker, Docker Compose, GitHub Actions
- Docs: OpenAPI/Swagger, Postman collection

**Environment constraints:** Docker NOT available on this machine. Node v22.23.1, Python 3.15.2 available. No internet to external LLM providers guaranteed — build with deterministic mock provider.

**Roles:** Patient, Receptionist, Doctor, Nurse, Laboratory Technician, Billing Officer, Hospital Administrator.

**Key files to create:** package.json (root + frontend + backend + python-service), tsconfig, next.config, docker-compose, Dockerfiles, .github/workflows, migrations, seeds, OpenAPI spec, Postman collection, all 11 docs.

**See also:** IMPLEMENTATION_PLAN.md (to be created).