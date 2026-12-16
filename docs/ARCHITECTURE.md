# System Architecture & Tech Stack

## 1. High-Level Architecture

MediCore follows a microservices-inspired modular monolith architecture for the backend, paired with a specialized analytics service.

```mermaid
graph TD
    Client[Next.js Frontend] --> LB[Nginx Reverse Proxy]
    LB --> API[Express.js Backend]
    LB --> Analytics[FastAPI Analytics]
    API --> PG[(PostgreSQL)]
    API --> Redis[(Redis Cache)]
    Analytics --> PG
    API --> AI[AI Mock/OpenAI]
```

## 2. Component Breakdown

### 2.1 Frontend (Presentation Layer)
- **Framework:** Next.js 15 (App Router).
- **State Management:** TanStack Query (React Query) for server state.
- **Styling:** Tailwind CSS 4 with CSS variables for medical theme.
- **Components:** Radix UI primitives + Lucide Icons.
- **Forms:** React Hook Form + Zod validation.

### 2.2 Backend (Business Logic Layer)
- **Runtime:** Node.js 22.
- **Framework:** Express.js.
- **Validation:** Zod for request schemas.
- **Database Access:** `pg` (node-postgres) with raw SQL for performance and transactional control.
- **Messaging:** Redis for idempotency tracking and simple job queues.

### 2.3 Analytics Service (Data Insight Layer)
- **Framework:** FastAPI.
- **Language:** Python 3.11.
- **Validation:** Pydantic V2.
- **Focus:** Complex aggregations, healthcare trends, and report generation.

### 2.4 Infrastructure
- **Containerization:** Docker with multi-stage builds.
- **Orchestration:** Docker Compose.
- **Web Server:** Nginx (Proxying, SSL Termination, Security Headers).
- **CI/CD:** GitHub Actions.

## 3. Data Flow

1. **Request:** Client sends request with `X-Request-Id`.
2. **Auth:** Middleware validates JWT and checks RBAC permissions.
3. **Validation:** Request body validated against Zod schema.
4. **Execution:** Controller executes business logic within a SQL transaction if necessary.
5. **Logging:** Winston logs the request outcome with the correlation ID.
6. **Response:** Standardized JSON response returned.

## 4. Key Design Patterns

- **Controller-Service-Repository:** Separation of concerns.
- **Middleware Chain:** Standardized auth, logging, and error handling.
- **Advisory Locking:** Distributed locking for concurrency control.
- **Circuit Breaker (Simple):** Graceful degradation for AI services.

---
Co-Authored-By: Claude Code <noreply@anthropic.com>
🤖 Generated with [Claude Code](https://claude.com/claude-code)
