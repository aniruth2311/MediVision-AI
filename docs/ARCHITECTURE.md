# MediVision AI — System Architecture

## Application Structure
- **`src/pages/LandingPage.tsx`** — Public informational healthcare overview, care journey, benefits, patient and professional onboarding, safety commitment, and general inquiry form (no direct module shortcuts or internal stack disclosures).
- **`src/pages/LoginPortal.tsx`** — Three isolated portals (`/login/admin`, `/login/professional`, `/login/user`) supporting Sign In, Sign Up (restricted on Admin; Professional accounts require Admin approval), and multi-step email-verified Forgot Password / Reset flows (Patient and Healthcare Professional portals).
- **`src/pages/dashboards/`** — Role-specific dashboards (`AdminDashboard`, `DoctorDashboard`, `UserDashboard`).
- **`src/pages/modules/`** — Eleven authenticated operational modules wrapped by `ModuleWorkspace` and permission guards:
  - `PreventiveCareModule` — Age-, sex-, and region-grounded preventive healthcare & screening checklists (`MoHFW/ICMR`, `WHO`, `CDC/USPSTF`, `NHS`) with saved plans and clinician notes
  - `RiskPredictionModule` — 13 transparent rule-based health assessments (Cardiovascular, Heart Disease, Hypertension, Type 2 Diabetes, Obesity & Metabolic, Stroke Risk, Respiratory, Kidney Health, Liver Health, Bone Health, Nutrition, Physical Activity, Sleep & Wellness) with contributing factor breakdowns
  - `AssistantModule` — Evidence-referenced clinical education assistant grounded in 16 curated public medical references
  - `AnatomyModule` + `AnatomyScene` — Full-body Three.js human anatomy atlas across 7 physiological systems and 12 selectable regions with layer separation
  - `AnalyticsModule` — Scoped platform usage metrics (`ADMIN` global / `HEALTHCARE_PROFESSIONAL` consented patient scope; blocked for `USER`) and World Bank / WHO global health indicators
  - `MedicineModule` — Safety-aware medication question answering with private saved answers
  - `FitnessModule` — Goal-, equipment-, and injury-aware personalized workout recommendations
  - `NutritionModule` — South Indian, North Indian, and Mixed Indian dietary planner with Mifflin-St Jeor targets and safe calorie floors
  - `HealthHistoryModule` — Unified longitudinal health timeline with category filtering and CSV export
  - `ProfileModule` — Patient and healthcare professional profile management with live BMI calculation
  - `ConsultationChatModule` — Consent-based, participant-only patient–doctor consultations (`ADMIN` oversight shows governance metadata only; message text remains participant-private)
- **`src/components/NumericInput.tsx`** & **`src/lib/numericInput.ts`** — Controlled decimal/integer input component supporting full clearing, backspace editing, paste sanitization, and validation without snapping back mid-edit.

## Backend Services (`server/` & `server.ts`)
- **`server/auth.ts`** — Custom salted `scrypt` password hashing, HMAC-SHA256 Bearer sessions (`SESSION_SECRET`), persistent token revocation (`revokedTokens`), 3-role enforcement (`ADMIN`, `HEALTHCARE_PROFESSIONAL`, `USER`), legacy role migration (`researcher` -> `USER`), user management, professional approvals, module permission grants/revocations, password reset challenges (`resetTokens`), and immutable audit logs.
- **`server/store.ts`** — Schema validation (`validateStoreShape`), atomic writes with `fs.fsyncSync()`, `.lastgood.json` safety mirror, FIFO write serialization lock, corrupted file quarantine, and SHA-256 checksummed backups under `data/backups/`.
- **`server/postgresStore.ts`** — Transactional PostgreSQL persistence layer (`medivision_state` & `medivision_backups`) using `pg`. Reconciles local store and PostgreSQL on boot: hydrates empty containers from remote PostgreSQL, migrates initial local accounts transactionally with checksum verification, and mirrors post-save writes to PostgreSQL.
- **`server/mailer.ts`** — Outbound email transport for password recovery using Resend REST API or SMTP (`nodemailer`), configurable via Secrets.
- **`server/securityMiddleware.ts`** — Case-insensitive request blocker denying direct HTTP access to `.env*`, `server/`, `data/`, `ml/`, and `.git/` before Vite/static/SPA handlers.
- **`server/gemini.ts`** — Server-side AI proxy with curated public health reference retrieval and strict non-diagnostic safety guardrails.
- **`server/mlDatasets.ts`, `server/mlTrainer.ts`, `server/mlStore.ts`, `server/mlBridge.ts`** — Self-contained 69-dataset catalog, open-access CSV ingestion/validation, CPU tabular ML training (`Logistic Regression`, `Random Forest`, `Gradient Boosting`), and local checkpoint management restricted to `ADMIN`.
- **`server/liveHealthData.ts`** & **`server/globalHealthData.ts`** — Public health feeds (`openFDA`, `disease.sh`) and World Bank / WHO global health trend indicators.

## Firebase & Firestore Status
- **Authentication**: Firebase Authentication is **not** used. All login, signup, session verification, and password recovery run on MediVision AI's custom Express backend (`scrypt` + HMAC-SHA256 Bearer tokens). `src/lib/firebase.ts` is kept solely so logout defensively signs out any stale client SDK state.
- **Firestore**: `server/firestoreAdapter.ts` remains **strictly inactive** (`FIRESTORE_ADAPTER_ACTIVE = false`) because the linked Firebase project (`isometric-factor-nm2sj`) is on the Starter Tier where server-side Admin SDK writes fail with HTTP 403 `PERMISSION_DENIED`. Permanent durability is provided by PostgreSQL (`DATABASE_URL`) rather than Firestore. `firestore.rules` and `firebase-blueprint.json` remain linted for rule hygiene.
