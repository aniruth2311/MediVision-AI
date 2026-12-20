import crypto from 'node:crypto';
import { Pool } from 'pg';
import {
  createTimestampedBackup,
  inspectStoreHealth,
  loadStoreFromDisk,
  registerPostSaveHook,
  saveStoreToDisk,
  summarizeStoreCounts,
  validateStoreShape,
  type PersistentDatabaseShape,
  type StoreRecordCounts,
} from './store.js';

export interface SqlQueryResult<Row = Record<string, unknown>> {
  rows: Row[];
}

export interface SqlClientLike {
  query<Row = Record<string, unknown>>(text: string, params?: unknown[]): Promise<SqlQueryResult<Row>>;
  release?: () => void;
}

export interface SqlPoolLike {
  query<Row = Record<string, unknown>>(text: string, params?: unknown[]): Promise<SqlQueryResult<Row>>;
  connect(): Promise<SqlClientLike>;
  end(): Promise<void>;
}

export interface StoragePersistenceStatus {
  provider: 'postgresql_remote' | 'local_json_ephemeral_fallback';
  permanentRemoteConnected: boolean;
  configuredViaEnv: boolean;
  remoteHost: string | null;
  sslEnabled: boolean;
  lastSyncedAt: string | null;
  lastRemoteSha256: string | null;
  lastError: string | null;
  reason: string;
  firebaseLimitationNote: string;
}

interface PrimaryStateRow {
  state_id: string;
  schema_version: number;
  admin_setup_claimed: boolean;
  payload_json: string;
  sha256: string;
  account_count: number;
  updated_at: string | Date;
}

interface RemoteBackupRow {
  backup_id: string;
  tag: string;
  sha256: string;
  account_count: number;
  payload_json?: string;
  created_at: string | Date;
}

const FIREBASE_LIMITATION_NOTE =
  'Configured Firebase project is on Starter Tier where server-side Firestore writes return HTTP 403 PERMISSION_DENIED; external PostgreSQL (DATABASE_URL) provides zero-cost permanent database durability.';

let activePool: SqlPoolLike | null = null;
let lastSyncedAt: string | null = null;
let lastRemoteSha256: string | null = null;
let lastError: string | null = null;
let remoteHostLabel: string | null = null;
let sslEnabledFlag = false;
let syncQueue: Promise<void> = Promise.resolve();
let isHydratingFromRemote = false;

export function computePayloadSha256(serializedJson: string): string {
  return crypto.createHash('sha256').update(serializedJson, 'utf8').digest('hex');
}

export function sanitizePostgresHost(connectionString: string): { host: string | null; sslLikely: boolean } {
  try {
    const url = new URL(connectionString);
    const sslMode = url.searchParams.get('sslmode')?.toLowerCase();
    const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    const sslLikely = sslMode === 'disable' ? false : !isLocal || sslMode === 'require';
    return {
      host: url.hostname || null,
      sslLikely,
    };
  } catch {
    return { host: null, sslLikely: false };
  }
}

export function getPostgresConnectionString(): string | null {
  const raw = process.env.DATABASE_URL?.trim();
  return raw && raw.length > 0 ? raw : null;
}

export function createPgPoolFromEnv(connectionString: string): SqlPoolLike {
  const { sslLikely } = sanitizePostgresHost(connectionString);
  const rejectUnauthorized =
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED?.trim().toLowerCase() !== 'false';
  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ...(sslLikely ? { ssl: { rejectUnauthorized } } : {}),
  });
  return pool as unknown as SqlPoolLike;
}

export async function ensurePostgresSchema(pool: SqlPoolLike): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS medivision_state (
      state_id TEXT PRIMARY KEY,
      schema_version INTEGER NOT NULL,
      admin_setup_claimed BOOLEAN NOT NULL DEFAULT FALSE,
      payload_json TEXT NOT NULL,
      sha256 TEXT NOT NULL,
      account_count INTEGER NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS medivision_backups (
      backup_id TEXT PRIMARY KEY,
      tag TEXT NOT NULL,
      sha256 TEXT NOT NULL,
      account_count INTEGER NOT NULL DEFAULT 0,
      payload_json TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export async function writeStateTransaction(
  pool: SqlPoolLike,
  data: PersistentDatabaseShape,
): Promise<{ sha256: string; accountCount: number; counts: StoreRecordCounts }> {
  const validation = validateStoreShape(data);
  if (!validation.valid) {
    throw new Error(`Refusing to persist invalid state to PostgreSQL: ${validation.errors.join('; ')}`);
  }
  const serialized = JSON.stringify(data, null, 2);
  const sha256 = computePayloadSha256(serialized);
  const accountCount = data.accounts.length;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `
        INSERT INTO medivision_state (
          state_id, schema_version, admin_setup_claimed, payload_json, sha256, account_count, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, NOW())
        ON CONFLICT (state_id) DO UPDATE SET
          schema_version = EXCLUDED.schema_version,
          admin_setup_claimed = EXCLUDED.admin_setup_claimed,
          payload_json = EXCLUDED.payload_json,
          sha256 = EXCLUDED.sha256,
          account_count = EXCLUDED.account_count,
          updated_at = NOW();
      `,
      ['primary', data.version, data.adminSetupClaimed, serialized, sha256, accountCount],
    );
    await client.query('COMMIT');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    client.release?.();
  }

  lastSyncedAt = new Date().toISOString();
  lastRemoteSha256 = sha256;
  lastError = null;
  return { sha256, accountCount, counts: validation.counts };
}

export async function readPrimaryStateFromPostgres(pool: SqlPoolLike): Promise<{
  exists: boolean;
  data: PersistentDatabaseShape | null;
  sha256: string | null;
  updatedAt: string | null;
}> {
  const res = await pool.query<PrimaryStateRow>(
    `SELECT state_id, schema_version, admin_setup_claimed, payload_json, sha256, account_count, updated_at
     FROM medivision_state
     WHERE state_id = $1`,
    ['primary'],
  );
  if (!res.rows || res.rows.length === 0) {
    return { exists: false, data: null, sha256: null, updatedAt: null };
  }
  const row = res.rows[0];
  const actualSha = computePayloadSha256(row.payload_json);
  if (actualSha !== row.sha256) {
    throw new Error('PostgreSQL primary state SHA-256 verification failed.');
  }
  const parsed = JSON.parse(row.payload_json) as PersistentDatabaseShape;
  const validation = validateStoreShape(parsed);
  if (!validation.valid) {
    throw new Error(`PostgreSQL primary state failed schema validation: ${validation.errors.join('; ')}`);
  }
  return {
    exists: true,
    data: parsed,
    sha256: actualSha,
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

export async function createPostgresBackup(
  pool: SqlPoolLike,
  data: PersistentDatabaseShape,
  tag = 'manual',
): Promise<{ backupId: string; sha256: string; accountCount: number }> {
  const validation = validateStoreShape(data);
  if (!validation.valid) {
    throw new Error(`Refusing to store invalid PostgreSQL backup: ${validation.errors.join('; ')}`);
  }
  const serialized = JSON.stringify(data, null, 2);
  const sha256 = computePayloadSha256(serialized);
  const cleanTag = tag.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'manual';
  const backupId = `pgbak-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(3).toString('hex')}`;

  await pool.query(
    `INSERT INTO medivision_backups (backup_id, tag, sha256, account_count, payload_json, created_at)
     VALUES ($1, $2, $3, $4, $5, NOW())`,
    [backupId, cleanTag, sha256, data.accounts.length, serialized],
  );
  return { backupId, sha256, accountCount: data.accounts.length };
}

export async function listPostgresBackups(
  pool: SqlPoolLike,
  limit = 20,
): Promise<{ backupId: string; tag: string; sha256: string; accountCount: number; createdAt: string }[]> {
  const res = await pool.query<RemoteBackupRow>(
    `SELECT backup_id, tag, sha256, account_count, created_at
     FROM medivision_backups
     ORDER BY created_at DESC
     LIMIT $1`,
    [Math.max(1, Math.min(limit, 100))],
  );
  return (res.rows ?? []).map((row) => ({
    backupId: row.backup_id,
    tag: row.tag,
    sha256: row.sha256,
    accountCount: Number(row.account_count) || 0,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  }));
}

export async function restorePostgresBackupById(
  pool: SqlPoolLike,
  backupId: string,
): Promise<{ data: PersistentDatabaseShape; sha256: string; counts: StoreRecordCounts }> {
  const res = await pool.query<RemoteBackupRow>(
    `SELECT backup_id, tag, sha256, account_count, payload_json, created_at
     FROM medivision_backups
     WHERE backup_id = $1`,
    [backupId],
  );
  const row = res.rows?.[0];
  const payloadJson = row?.payload_json;
  if (!row || typeof payloadJson !== 'string' || payloadJson.length === 0) {
    throw new Error(`PostgreSQL backup "${backupId}" was not found.`);
  }
  const actualSha = computePayloadSha256(payloadJson);
  if (actualSha !== row.sha256) {
    throw new Error(`PostgreSQL backup "${backupId}" failed SHA-256 checksum verification.`);
  }
  const parsed = JSON.parse(payloadJson) as PersistentDatabaseShape;
  const validation = validateStoreShape(parsed);
  if (!validation.valid) {
    throw new Error(`PostgreSQL backup "${backupId}" failed validation: ${validation.errors.join('; ')}`);
  }
  await writeStateTransaction(pool, parsed);
  return { data: parsed, sha256: actualSha, counts: validation.counts };
}

/**
 * Safely reconciles local disk data and remote PostgreSQL state without overwriting existing accounts.
 */
export async function reconcileAndMigrateStorage(options: {
  pool: SqlPoolLike;
  localStorePath?: string;
  applyToMemory: (data: PersistentDatabaseShape) => void;
  getMemorySnapshot: () => PersistentDatabaseShape;
}): Promise<{
  action: 'hydrated_from_postgres' | 'migrated_local_to_postgres' | 'verified_in_sync' | 'merged_to_postgres';
  accountCount: number;
  sha256: string;
}> {
  const { pool, localStorePath, applyToMemory, getMemorySnapshot } = options;
  await ensurePostgresSchema(pool);

  const localDiskExists = inspectStoreHealth(localStorePath).exists;
  const localData = localDiskExists ? loadStoreFromDisk(localStorePath) : getMemorySnapshot();
  const localCounts = summarizeStoreCounts(localData);
  const remote = await readPrimaryStateFromPostgres(pool);

  // Case 1: Container rebuilt / fresh disk with remote PostgreSQL accounts already stored -> restore from PostgreSQL!
  if (remote.exists && remote.data && (!localDiskExists || localCounts.accounts === 0)) {
    isHydratingFromRemote = true;
    try {
      saveStoreToDisk(remote.data, localStorePath);
      applyToMemory(remote.data);
    } finally {
      isHydratingFromRemote = false;
    }
    lastRemoteSha256 = remote.sha256;
    lastSyncedAt = new Date().toISOString();
    return {
      action: 'hydrated_from_postgres',
      accountCount: remote.data.accounts.length,
      sha256: remote.sha256 ?? '',
    };
  }

  // Case 2: PostgreSQL has no records yet, local store holds existing accounts -> verified backup + transactional migrate
  if (!remote.exists || !remote.data || remote.data.accounts.length === 0) {
    if (localDiskExists && localData.accounts.length > 0) {
      createTimestampedBackup(localStorePath, undefined, 'pre-pg-migration');
    }
    if (localData.accounts.length > 0) {
      await createPostgresBackup(pool, localData, 'initial-migration');
    }
    const writeRes = await writeStateTransaction(pool, localData);
    const verify = await readPrimaryStateFromPostgres(pool);
    if (!verify.exists || verify.sha256 !== writeRes.sha256) {
      throw new Error('PostgreSQL migration read-back checksum verification failed.');
    }
    return {
      action: 'migrated_local_to_postgres',
      accountCount: writeRes.accountCount,
      sha256: writeRes.sha256,
    };
  }

  // Case 3: Both remote & local have accounts. Check exact match first.
  const localSerialized = JSON.stringify(localData, null, 2);
  const localSha = computePayloadSha256(localSerialized);
  if (localSha === remote.sha256) {
  // Restore verified PostgreSQL data into application memory,
  // even when local and remote storage are already synchronized.
  applyToMemory(remote.data);

  lastRemoteSha256 = remote.sha256;
  lastSyncedAt = new Date().toISOString();

  return {
    action: 'verified_in_sync',
    accountCount: remote.data.accounts.length,
    sha256: remote.sha256,
  };
}

  // Both differ (e.g., remote had updates or local had updates before DATABASE_URL was added).
  // Preserve every unique account without overwriting existing ones: keep remote accounts as base
  // if remote has strictly more accounts or local only gained new accounts cleanly.
  const mergedAccountsByUid = new Map(remote.data.accounts.map((a) => [a.uid, a]));
  for (const acc of localData.accounts) {
    const existing = mergedAccountsByUid.get(acc.uid);
    if (!existing) {
      mergedAccountsByUid.set(acc.uid, acc);
    } else if (acc.updatedAt > existing.updatedAt) {
      mergedAccountsByUid.set(acc.uid, acc);
    }
  }

  const pickNewerCollections = localData.auditLogs.length >= remote.data.auditLogs.length ? localData : remote.data;
  const merged: PersistentDatabaseShape = {
    ...pickNewerCollections,
    adminSetupClaimed:
      remote.data.adminSetupClaimed ||
      localData.adminSetupClaimed ||
      Array.from(mergedAccountsByUid.values()).some((a) => a.role === 'ADMIN'),
    accounts: Array.from(mergedAccountsByUid.values()),
  };

  if (localDiskExists) {
    createTimestampedBackup(localStorePath, undefined, 'pre-pg-reconcile');
  }
  await createPostgresBackup(pool, remote.data, 'pre-reconcile');
  const writeRes = await writeStateTransaction(pool, merged);

  isHydratingFromRemote = true;
  try {
    saveStoreToDisk(merged, localStorePath);
    applyToMemory(merged);
  } finally {
    isHydratingFromRemote = false;
  }

  return {
    action: 'merged_to_postgres',
    accountCount: writeRes.accountCount,
    sha256: writeRes.sha256,
  };
}

export function enqueuePostgresSync(data: PersistentDatabaseShape): void {
  if (!activePool || isHydratingFromRemote) return;
  const pool = activePool;
  const snapshot = structuredClone(data);
  syncQueue = syncQueue
    .catch(() => undefined)
    .then(async () => {
      try {
        await writeStateTransaction(pool, snapshot);
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'PostgreSQL sync error.';
        console.error('PostgreSQL persistence sync error:', lastError);
      }
    });
}

export async function flushPostgresSync(): Promise<void> {
  await syncQueue.catch(() => undefined);
}

export async function initPersistentStorage(options: {
  applyToMemory: (data: PersistentDatabaseShape) => void;
  getMemorySnapshot: () => PersistentDatabaseShape;
  localStorePath?: string;
  customPool?: SqlPoolLike | null;
}): Promise<StoragePersistenceStatus> {
  const connStr = getPostgresConnectionString();
  if (!connStr && !options.customPool) {
    activePool = null;
    remoteHostLabel = null;
    sslEnabledFlag = false;
    registerPostSaveHook(null);
    return getStoragePersistenceStatus();
  }

  const meta = connStr ? sanitizePostgresHost(connStr) : { host: 'custom-pool', sslLikely: false };
  remoteHostLabel = meta.host;
  sslEnabledFlag = meta.sslLikely;

  const pool = options.customPool ?? createPgPoolFromEnv(connStr!);
  try {
    await reconcileAndMigrateStorage({
      pool,
      localStorePath: options.localStorePath,
      applyToMemory: options.applyToMemory,
      getMemorySnapshot: options.getMemorySnapshot,
    });
    activePool = pool;
    lastError = null;
    registerPostSaveHook((normalized) => {
      enqueuePostgresSync(normalized);
    });
  } catch (err) {
    lastError = err instanceof Error ? err.message : 'Unable to connect to PostgreSQL.';
    console.error('PostgreSQL startup persistence initialization failed; falling back to local JSON store:', lastError);
    activePool = null;
    registerPostSaveHook(null);
    if (!options.customPool) {
      await pool.end().catch(() => {});
    }
  }
  return getStoragePersistenceStatus();
}

export async function shutdownPersistentStorage(): Promise<void> {
  await flushPostgresSync();
  registerPostSaveHook(null);
  if (activePool) {
    const pool = activePool;
    activePool = null;
    await pool.end().catch(() => {});
  }
}

export function getStoragePersistenceStatus(): StoragePersistenceStatus {
  const configured = Boolean(getPostgresConnectionString()) || Boolean(activePool);
  if (activePool) {
    return {
      provider: 'postgresql_remote',
      permanentRemoteConnected: true,
      configuredViaEnv: Boolean(getPostgresConnectionString()),
      remoteHost: remoteHostLabel,
      sslEnabled: sslEnabledFlag,
      lastSyncedAt,
      lastRemoteSha256,
      lastError,
      reason: 'External PostgreSQL persistence is active with ACID transactions and automatic checksum verification.',
      firebaseLimitationNote: FIREBASE_LIMITATION_NOTE,
    };
  }
  return {
    provider: 'local_json_ephemeral_fallback',
    permanentRemoteConnected: false,
    configuredViaEnv: configured,
    remoteHost: remoteHostLabel,
    sslEnabled: sslEnabledFlag,
    lastSyncedAt,
    lastRemoteSha256,
    lastError,
    reason: configured
      ? `PostgreSQL connection failed (${lastError ?? 'unknown error'}). Operating on container-local JSON store fallback.`
      : 'DATABASE_URL is not configured in environment secrets. Accounts are stored in container-local JSON (ephemeral across full container rebuilds). Configure a zero-cost Neon or Supabase PostgreSQL DATABASE_URL in Settings > Secrets for permanent persistence.',
    firebaseLimitationNote: FIREBASE_LIMITATION_NOTE,
  };
}
