# MediVision AI — Local Setup & Deployment Guide

## Environment Variables
Configure secrets in **Settings → Secrets** for hosted environments or in a gitignored local `.env` copied from `.env.example` (never commit plaintext credentials):

- `SESSION_SECRET` **(Strongly Recommended in Production)**: 256-bit HMAC signing secret for Bearer tokens. Keeps active sessions valid across server restarts.
- `DATABASE_URL` **(Recommended for Rebuild Durability)**: External PostgreSQL connection string (e.g., Neon or Supabase free tier). Enables transactional remote storage (`medivision_state`, `medivision_backups`) and automatic hydration on container rebuilds.
- `DATABASE_SSL_REJECT_UNAUTHORIZED`: Defaults to `true` for TLS certificate verification on remote PostgreSQL connections.
- `APP_URL`: Public origin URL used when constructing single-use password reset verification links.
- `ADMIN_BOOTSTRAP_PASSWORD`: Optional server-side authorization password protecting one-time Initial Administrator Setup on `/login/admin`. No administrator email, username, or password is hardcoded in source code.
- `GEMINI_API_KEY`: Server-side API key enabling live referenced responses in the Medical Information Assistant.
- **Outbound Email Delivery** (Required for self-service password reset emails; choose Resend **or** SMTP):
  - **Resend**: `RESEND_API_KEY` and `MAIL_FROM`
  - **SMTP**: `SMTP_HOST`, `SMTP_PORT` (default `587`), `SMTP_SECURE` (`true` for port `465`), `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` (or `MAIL_FROM`)

## Three-Role Access Control Model
MediVision AI enforces three canonical roles server-side:
1. `ADMIN`: User governance, healthcare professional application approvals/rejections, module permission grants/revocations, audit log review, storage status monitoring, and dataset/ML model governance. No self-registration once an administrator exists.
2. `HEALTHCARE_PROFESSIONAL`: Self-registration creates a `pending_approval` account requiring `ADMIN` approval before login succeeds.
3. `USER`: Patient/member self-registration creates an active personal health workspace immediately.

Obsolete legacy `researcher` role assignments are automatically migrated to `USER`.

## Password Recovery Setup
- **Patient (`USER`) & Healthcare Professional (`HEALTHCARE_PROFESSIONAL`)**: Multi-step email-verified reset via `/login/user` or `/login/professional` (`POST /api/auth/forgot-password` -> `verify-reset-code` -> `reset-password`). Reset codes and tokens are **never** returned in API responses or written to server logs; they are delivered solely via configured SMTP or Resend email.
- **Administrator (`ADMIN`)**: Protected against public self-service password reset requests (`POST /api/auth/forgot-password` refuses `ADMIN` resets cleanly).

## Security & Sensitive Path Protection
`server/securityMiddleware.ts` and `vite.config.ts` block direct HTTP access (HTTP `403`) to `.env`, `.env.*` (case-insensitive), `server/`, `data/`, `ml/`, and `.git/` before Vite middleware, static serving, and SPA fallback handlers run.

## Self-Contained Local ML & Dataset Governance
MediVision AI manages its 69-dataset healthcare registry, open-access CSV ingestion/validation, and CPU tabular ML training (`Logistic Regression`, `Random Forest`, `Gradient Boosting`) natively inside **Administrator Console → Datasets & Models** (`server/mlDatasets.ts`, `server/mlTrainer.ts`, `server/mlStore.ts`), storing checkpoints under `data/ml/models/`. Companion Python GPU scripts for imaging archives live in `ml/preprocessing/` and `ml/training/`.
