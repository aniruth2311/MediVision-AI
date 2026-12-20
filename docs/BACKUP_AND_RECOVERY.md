# MediVision AI — Storage Reliability, Backup & Recovery Guide

## Active Persistence Model
1. **Primary Durable Database (`DATABASE_URL`)**: When `DATABASE_URL` is configured in Secrets, `server/postgresStore.ts` maintains two tables (`medivision_state` and `medivision_backups`) using ACID PostgreSQL transactions (`BEGIN` / `COMMIT` / `ROLLBACK`) and SHA-256 read-back verification.
2. **Local Store Cache & Fallback (`data/medivision-store.json`)**: Container-local JSON store (`0600` inside `0700` `data/`, excluded from git via `.gitignore`). Used for synchronous in-memory reads, as automatic fallback if `DATABASE_URL` is absent or unreachable, and hydrated automatically from PostgreSQL (`hydrated_from_postgres`) on container rebuilds when `DATABASE_URL` is active.
3. **Authentication**: Custom server-side salted `scrypt` password hashing + HMAC-SHA256 Bearer tokens (`server/auth.ts`). Password salts and hashes remain inside authorized backend persistence only.
4. **Firebase Status**: Project `isometric-factor-nm2sj` operates on Starter Tier where server-side Admin SDK Firestore writes return HTTP 403 `PERMISSION_DENIED`. `server/firestoreAdapter.ts` remains strictly inactive (`FIRESTORE_ADAPTER_ACTIVE = false`).

## Startup Reconciliation Rules (`reconcileAndMigrateStorage`)
- **Fresh / Rebuilt Container (`local` missing or 0 accounts, `PostgreSQL` has accounts)**: Restores `data/medivision-store.json` from verified PostgreSQL `primary` state and loads all accounts and records into memory (`hydrated_from_postgres`).
- **Initial Migration (`PostgreSQL` empty, `local` has existing accounts)**: Creates a verified local `.pre-pg-migration.<sha6>.bak.json` backup, stores an `initial-migration` snapshot in `medivision_backups`, writes `primary` state in a transaction, and verifies the PostgreSQL SHA-256 digest read-back (`migrated_local_to_postgres`).
- **Both Populated & Matching SHA-256**: Confirms synchronization cleanly (`verified_in_sync`) without modifying any account.
- **Divergent States**: Preserves all unique accounts by UID without deleting or resetting credentials, writes backups on both sides (`pre-pg-reconcile` and `pre-reconcile`), and reconciles state safely.

## Local Store Safeguards (`server/store.ts`)
1. **Pre-write schema & integrity validation** (`validateStoreShape`): Validates required collections, credential formats, role/status enums, unique IDs/emails, and consultation message foreign keys before opening temporary files.
2. **Atomic writes with `fsync`** (`saveStoreToDisk`): Writes `0600` temp file, calls `fs.fsyncSync()`, rotates `.lastgood.json`, and atomically renames over the primary path.
3. **FIFO Async Write Lock** (`runWithStoreLock`): Serializes mutations to prevent interleaved read-modify-write races.
4. **Automatic Corruption Quarantine** (`loadStoreFromDisk`): Quarantines corrupted files as `*.corrupted.<timestamp>.json` and restores automatically from `.lastgood.json` or verified backups.

## CLI Verification, Backup & Recovery Commands
All CLI commands print only anonymized record counts, file paths, and SHA-256 checksums — never passwords, hashes, emails, tokens, or clinical chat content.

```bash
# Local JSON store verification & backup
npx tsx server/storageCli.ts verify
npx tsx server/storageCli.ts backup pre-change
npx tsx server/storageCli.ts restore data/backups/<backup-filename>.bak.json

# PostgreSQL verification, backup & restore (requires DATABASE_URL in environment)
npx tsx server/storageCli.ts verify-postgres
npx tsx server/storageCli.ts migrate-postgres
npx tsx server/storageCli.ts backup-postgres pre-change
npx tsx server/storageCli.ts list-postgres-backups
npx tsx server/storageCli.ts restore-postgres <backupId>
```

## Administrator In-App Storage Status
Verified `ADMIN` accounts can inspect live persistence mode (`postgresql_remote` vs `local_json_ephemeral_fallback`), remote host label, last sync timestamp, and checksum status via **Administrator Console → Overview** (`GET /api/admin/storage/status`).
