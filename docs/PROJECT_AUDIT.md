# MediCore Project Status

**Status: In progress — not verified for production deployment**

MediCore is being aligned with the Tayana 3 assessment brief. This status distinguishes implemented/tested code from sandbox functionality and environment-dependent work. Local database workflows have been exercised, but that does not establish that containers or production deployment work in their intended environment.

## Implemented and locally tested

- Express API with JWT authentication, role checks, tenant/record scoping, clinical consent checks, audit events, and explicit status transitions for key clinical and billing workflows.
- Patient self-registration with a linked patient profile; public registration refuses to claim an existing patient record without an authorized verification process.
- Local Next.js care workspace, registration/sign-in, billing flows, role-aware navigation, and API-backed forms. The dashboard overview reads role- and tenant-scoped patient, appointment, provider, and billing aggregates from PostgreSQL; appointment previews use server-side date filters.
- PostgreSQL 15 UTF-8 local database with migrations 001–008 and the administrator seed applied. Database-backed admin login, provider scheduling, slot lookup, appointment booking/listing, overlap rejection, no-show slot release, and persistent AI conversations/feedback were verified.
- FastAPI analytics endpoints with synthetic data workflows.
- The optional Python analytics summary displays clearly labeled synthetic samples; these are not live hospital metrics.
- Local FHIR-shaped synthetic import/export and notification simulation. The notification sandbox does not send email or SMS.
- Optional AI workflow assistant with server-loaded authorized patient context, external-provider consent gating, bounded per-user requests, feedback, and a deterministic mock provider by default. It cannot change records or offer diagnosis/treatment recommendations.
- Backend suite: 20 suites / 127 tests passed. Python analytics suite: 12 tests passed. The frontend production build passed from an isolated working copy; the OneDrive-managed `.next` cache blocks in-place cleanup.

## Partial or not verified

- The local PostgreSQL cluster uses port 5433; fresh migrations and seed were verified there. Docker deployment and upgrades against an existing database remain unverified. Redis is present only as an optional Compose service and is not used by the API. Without pgvector, embeddings use the array fallback; vector search and the retrieval pipeline remain unimplemented.
- AI conversations, message history, and feedback persist in PostgreSQL with user/tenant ownership, patient-scope isolation, a 30-minute inactivity expiry, and bounded per-user/per-conversation history. A backend worker purges expired rows every minute, while owner-scoped reads also remove expired rows. A retrieval/embedding pipeline, formal agent state/checkpointing, approval gates, and evaluation/observability remain unimplemented.
- FHIR functionality is a synthetic local sandbox, not an external FHIR server integration. Notification receipts are in-memory simulations only.
- Python dashboard figures remain hard-coded synthetic demonstration aggregates; the dashboard overview itself uses live, role- and tenant-scoped database aggregates. Production authentication for the Python analytics service is not implemented.
- Weekly provider hours, timezone-aware available slots, server-side booking checks, and tenant/record-scoped waitlist requests are implemented. Staff can mark requests contacted and link them to an actual scheduled appointment. Automatic matching and outbound notifications remain incomplete. Several roles share the care workspace rather than having a fully distinct end-to-end screen set.
- CI/CD workflow now has migration, seed, lint, dependency-audit, test, and non-publishing container-build gates. Docker Desktop was installed locally, and container definitions now use non-root runtime users plus Compose environment-provided database passwords. Docker engine startup is awaiting Windows WSL/VirtualMachinePlatform prerequisites and elevation; container health, backups, deployment, and incident-response evidence remain environment-dependent.
- The OpenAPI specification covers the main API but may not yet reflect every route and response contract.

## Verification run

Run from the repository root:

```powershell
Set-Location backend; npm test -- --runInBand
Set-Location ..\python-service; python -m pytest -q
Set-Location ..\frontend; npm run build
```

The backend and Python commands passed on the latest run. Complete database-backed integration checks before treating the project as ready to deploy.
