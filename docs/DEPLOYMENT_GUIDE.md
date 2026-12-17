# Deployment & Infrastructure Guide

## 1. Containerization

MediCore container definitions and Compose orchestration are provided for a multi-service architecture.

### 1.1 Docker Services
- `medicore-backend`: Node.js Express API.
- `medicore-frontend`: Next.js production server.
- `medicore-analytics`: Python FastAPI service.
- `medicore-postgres`: Primary database.
- `medicore-redis`: Caching and idempotency.

## 2. Local Deployment

```bash
docker-compose up --build
```
Set `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `SEED_ADMIN_EMAIL`, and `SEED_ADMIN_PASSWORD` in a Git-ignored `.env` before starting. This command builds all images and starts the containers. The frontend will be available at `http://localhost:3000` and the API at `http://localhost:5000/api/v1`.
Container runtime users are non-root, and Compose database credentials are supplied through environment variables rather than committed source files.

Current local status: Docker Desktop and the Docker CLI are installed, but the Windows WSL/VirtualMachinePlatform prerequisites and Docker engine require host setup/restart before the local stack can be executed.

## 3. Production Deployment Strategy

### 3.1 Orchestration
Recommended: **Kubernetes (K8s)** or **AWS ECS**.
- Use Helm charts for managing deployments.
- Horizontal Pod Autoscaling (HPA) for backend services.

### 3.2 Database
- Use a managed service like AWS RDS (PostgreSQL) or GCP Cloud SQL.
- Enable automated backups and Multi-AZ for high availability.

### 3.3 Security
- Terminate SSL/TLS at the Load Balancer (AWS ALB / Nginx Ingress).
- Store secrets in AWS Secrets Manager or HashiCorp Vault.
- Network Policies to restrict inter-service communication (e.g., only backend can talk to Postgres).

## 4. CI/CD (GitHub Actions)

The included `.github/workflows/ci.yml` performs:
1. **Linting:** Checks JS/TS/Python code style.
2. **Testing:** Runs Jest and Pytest.
3. **Building:** Verifies Next.js build.
4. **Container build:** Builds backend, frontend, and analytics images without publishing them. Publishing requires an explicit approved registry/CD configuration.

## 5. Maintenance

- **Logs:** Logs should be forwarded to a centralized system (ELK Stack / CloudWatch).
- **Updates:** Run `npm audit` and `pip list --outdated` regularly.
- **Backups:** Daily DB snapshots + Point-in-time recovery.

## 6. Render Blueprint

The root `render.yaml` configures the API, frontend, and analytics services on Render's free plans and does not create a database. To avoid Render's one-free-database limit, set `DATABASE_URL` on the API service to the connection string of an existing PostgreSQL database in the Render dashboard; do not commit the connection string. Create or sync the Blueprint from the repository and provide the requested `SEED_ADMIN_EMAIL`; Render generates the administrator password and JWT secrets. Keep `ENABLE_DEMO_ACCOUNTS` and `NEXT_PUBLIC_ENABLE_DEMO_ACCOUNTS` disabled for production. Local demo-role accounts use a known development password and must not be enabled on a public deployment. The free web services may spin down when idle, and the free database has limited retention and availability; do not use this setup for persistent production hospital data. Confirm the selected plans in Render before deploying, and do not upgrade any service if you want to avoid charges.

The frontend routes API and analytics calls through same-origin paths, then connects to the API and analytics services over Render's private network. If the generated frontend service URL differs from the value in the API's `CORS_ORIGINS`, update that environment variable before testing browser access.

## 7. Vercel Services

The root `vercel.json` configures three Vercel services: Next.js frontend, Express API, and FastAPI analytics. The frontend is public at `/`, and the API is routed at `/api/*`. The Python analytics service stays internal; the frontend's `/analytics/overview` route handler calls it through the `ANALYTICS_SERVICE_URL` service binding. The frontend's `next.config.js` retains local rewrites for non-Vercel development and disables them on Vercel, where the root service rewrites own routing.

Vercel does not provision this application's PostgreSQL database or run its migrations/seeds. Configure `DATABASE_URL`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET` in the Vercel project, then run `npm run migrate` and `npm run seed` from `backend` against that database as a controlled setup step. Use a managed PostgreSQL provider and its pooled connection URL where available. Keep demo accounts disabled in production; provide a unique `SEED_ADMIN_EMAIL` and strong `SEED_ADMIN_PASSWORD` for initial administrator setup.

---
Co-Authored-By: Claude Code <noreply@anthropic.com>
🤖 Generated with [Claude Code](https://claude.com/claude-code)
