# MediVision AI — Preventive Healthcare & Education Platform

MediVision AI is a full-stack web application built with React 19, TypeScript, Tailwind CSS, Express, Three.js, and PostgreSQL/JSON persistence. It provides role-isolated workspaces for Patients (`USER`), Healthcare Professionals (`HEALTHCARE_PROFESSIONAL`), and Administrators (`ADMIN`), featuring 13 transparent rule-based health risk assessments, preventive healthcare planning, medication safety guides, a full-body 3D anatomy atlas, personalized fitness and regional Indian nutrition planners, consent-based patient–clinician consultations, and an administrator dataset & ML training console.

> **Educational Platform Notice:** MediVision AI provides non-diagnostic health education and rule-based wellness estimates only. It does not replace professional medical diagnosis, treatment, or emergency care.

---

## Directory Overview

- **`src/`** — Frontend SPA (Vite + React 19 + TypeScript + Tailwind CSS)
  - `src/pages/LandingPage.tsx` — Public informational portal & support inquiry form
  - `src/pages/LoginPortal.tsx` — Isolated login portals (`/login/admin`, `/login/professional`, `/login/user`) + email-verified password recovery
  - `src/pages/dashboards/` — `AdminDashboard`, `DoctorDashboard`, `UserDashboard`
  - `src/pages/modules/` — 11 operational modules (`PreventiveCareModule`, `RiskPredictionModule`, `AssistantModule`, `AnatomyModule`, `AnalyticsModule`, `MedicineModule`, `FitnessModule`, `NutritionModule`, `HealthHistoryModule`, `ProfileModule`, `ConsultationChatModule`)
  - `src/components/` — Reusable UI (`TopNav`, `Footer`, `NumericInput`, `PasswordInput`, `AdminMlManager`, `BrandLogo`, `MedicalDisclaimer`)
  - `src/context/AuthContext.tsx` — Session management (in-memory Bearer token; no secrets in browser storage)
  - `src/lib/` — Pure TypeScript clinical calculators, wellness/preventive logic, numeric input validation, analytics logic, and shared types
- **`server/`** — Express API, authentication, persistence, email, and ML backend
  - `server.ts` — Main application entrypoint mounting API routes, sensitive-path middleware, and Vite dev middleware or production `dist/`
  - `server/app.ts` — Express API endpoints with Zod validation, role checks, and permission enforcement
  - `server/auth.ts` — Salted `scrypt` password hashing, HMAC-SHA256 Bearer tokens, persistent session revocation, reset tokens, and immutable audit logs
  - `server/store.ts` — Atomic `fsync` JSON persistence, FIFO write locking, SHA-256 verification, quarantine recovery, and timestamped backups
  - `server/postgresStore.ts` — Transactional PostgreSQL persistence & backup mirror (`medivision_state`, `medivision_backups`) with startup reconciliation
  - `server/mailer.ts` — Real outbound password reset email transport via SMTP (`nodemailer`) or Resend REST API
  - `server/securityMiddleware.ts` — Blocks direct HTTP access to `.env*`, `server/`, `data/`, `ml/`, and `.git/`
  - `server/mlDatasets.ts`, `server/mlTrainer.ts`, `server/mlStore.ts`, `server/mlBridge.ts` — 69-dataset verified registry, CSV validation, CPU tabular ML training, and model governance
  - `server/gemini.ts`, `server/liveHealthData.ts`, `server/globalHealthData.ts` — Medical information proxy and public health feeds
- **`docs/`** — System architecture, setup instructions, backup/recovery runbook, and audit report
- **`ml/`** — Companion Python scripts and requirements for optional offline imaging preprocessing and GPU model training

---

## Prerequisites

- **Node.js** 20+ (tested on Node v22.24.0) and **npm**
- **PostgreSQL** connection URL (recommended for permanent container-rebuild durability, e.g. Neon / Supabase / Render free tier)
- **Outbound Email Credentials** (SMTP or Resend) for self-service password reset delivery
- Optional: `GEMINI_API_KEY` for live Medical Information Assistant answers

---

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment secrets**
   Copy `.env.example` to `.env` for local development, or configure secrets in your hosting platform (**Settings → Secrets**):
   ```bash
   cp .env.example .env
   ```
   Key variables (never commit `.env`):
   - `SESSION_SECRET` — Persistent 256-bit HMAC signing secret for Bearer tokens
   - `DATABASE_URL` — PostgreSQL connection string (`DATABASE_SSL_REJECT_UNAUTHORIZED=true`)
   - `APP_URL` — Public origin used when generating password-reset verification links
   - `ADMIN_BOOTSTRAP_PASSWORD` — Optional secret guarding one-time Administrator setup
   - `GEMINI_API_KEY` — Server-side key for Medical Assistant responses
   - `RESEND_API_KEY` + `MAIL_FROM` **or** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — Outbound password recovery delivery

3. **Run in development mode**
   ```bash
   npm run dev
   ```
   The server listens on `http://localhost:3000`.

4. **Build and run in production**
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

---

## Quality Checks, Tests & Storage CLI

```bash
# TypeScript type-check
npm run lint

# Security rules check
npx eslint firestore.rules

# Full unit & integration test suite (server + client pure logic)
MEDIVISION_DISABLE_DISK_PERSIST=1 npx tsx --test src/lib/*.test.ts server/*.test.ts

# Production Vite build
npm run build

# Storage & database integrity / backup commands (outputs counts & SHA-256 only, zero PII)
npx tsx server/storageCli.ts verify
npx tsx server/storageCli.ts backup manual-tag
npx tsx server/storageCli.ts verify-postgres
npx tsx server/storageCli.ts backup-postgres manual-tag
```

---

## Documentation Index

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Frontend modules, backend services, auth & persistence architecture
- [`docs/SETUP.md`](docs/SETUP.md) — Environment secrets, database provisioning, email recovery setup, and initial Administrator bootstrap
- [`docs/BACKUP_AND_RECOVERY.md`](docs/BACKUP_AND_RECOVERY.md) — Local JSON safeguards, PostgreSQL sync/hydration, and point-in-time restore procedures
- [`docs/FINAL_AUDIT_REPORT.md`](docs/FINAL_AUDIT_REPORT.md) — Release verification summary
