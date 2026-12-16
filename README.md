# MediCore Hospital Management Platform

MediCore is a comprehensive, enterprise-grade hospital management platform designed to streamline healthcare operations, enhance patient care, and leverage AI for clinical insights.

## 🚀 Overview

MediCore provides a robust suite of tools for managing patients, appointments, providers, departments, billing, and lab results. It is built with a modern tech stack, focusing on security, performance, and scalability.

### Key Features

- **RBAC (Role-Based Access Control):** 7 distinct roles (Super Admin, Hospital Admin, Doctor, Nurse, Receptionist, Billing Clerk, Pharmacist).
- **Patient Management:** Comprehensive patient records, history, and consent tracking.
- **Appointment Scheduling:** Conflict-prevention logic, idempotency, and automated status tracking.
- **AI Clinical Insights:** AI-powered analysis of patient data for diagnosis support and treatment suggestions.
- **Analytics Service:** Dedicated Python FastAPI service for complex healthcare trends and operational analytics.
- **Audit Logging:** Detailed tracking of all sensitive operations for compliance.
- **Security-First:** JWT with rotation, record-level authorization, and encrypted data handling.

## 🛠 Tech Stack

- **Frontend:** [Next.js 15](frontend/), React 19, Tailwind CSS 4, Lucide Icons.
- **Backend:** [Node.js / Express](backend/), PostgreSQL, Redis, Winston Logging.
- **Analytics:** [Python / FastAPI](python-service/), Pydantic, Pytest.
- **Infrastructure:** Docker, Docker Compose, Nginx.
- **CI/CD:** GitHub Actions.

## 🏁 Getting Started

### Prerequisites

- Node.js >= 20.x
- Python >= 3.11
- PostgreSQL & Redis (or Docker)

### Local Setup

1. **Clone the repository:**
   ```bash
   git clone <repo-url>
   cd tayana-03
   ```

2. **Environment Variables:**
   ```bash
   cp .env.example .env
   # Update .env with your local configuration
   ```

3. **Backend Setup:**
   ```bash
   cd backend
   npm install
   npm run migrate
   npm start
   ```

4. **Frontend Setup:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

5. **Python Service Setup:**
   ```bash
   cd python-service
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```

### Using Docker

```bash
docker-compose up --build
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

---
Co-Authored-By: Claude Code <noreply@anthropic.com>
🤖 Generated with [Claude Code](https://claude.com/claude-code)
