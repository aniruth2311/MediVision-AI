import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  computePayloadSha256,
  createPostgresBackup,
  ensurePostgresSchema,
  flushPostgresSync,
  getStoragePersistenceStatus,
  initPersistentStorage,
  listPostgresBackups,
  readPrimaryStateFromPostgres,
  reconcileAndMigrateStorage,
  restorePostgresBackupById,
  shutdownPersistentStorage,
  writeStateTransaction,
  type SqlClientLike,
  type SqlPoolLike,
  type SqlQueryResult,
} from './postgresStore.js';
import {
  createEmptyDatabase,
  loadStoreFromDisk,
  saveStoreToDisk,
  type PersistentDatabaseShape,
} from './store.js';

interface StateRow {
  state_id: string;
  schema_version: number;
  admin_setup_claimed: boolean;
  payload_json: string;
  sha256: string;
  account_count: number;
  updated_at: Date;
}

interface BackupRow {
  backup_id: string;
  tag: string;
  sha256: string;
  account_count: number;
  payload_json: string;
  created_at: Date;
}

class InMemoryMockPgPool implements SqlPoolLike {
  public ddlExecuted: string[] = [];
  public stateTable = new Map<string, StateRow>();
  public backupTable = new Map<string, BackupRow>();
  public failNextCommit = false;
  public closed = false;

  async query<Row = Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ): Promise<SqlQueryResult<Row>> {
    const normalized = text.trim();

    if (normalized.startsWith('CREATE TABLE IF NOT EXISTS')) {
      this.ddlExecuted.push(normalized);
      return { rows: [] };
    }

    if (normalized.startsWith('SELECT state_id')) {
      const stateId = String(params[0] ?? '');
      const row = this.stateTable.get(stateId);
      return { rows: row ? ([row] as unknown as Row[]) : [] };
    }

    if (normalized.startsWith('INSERT INTO medivision_state')) {
      const [stateId, schemaVersion, adminSetupClaimed, payloadJson, sha256, accountCount] = params;
      this.stateTable.set(String(stateId), {
        state_id: String(stateId),
        schema_version: Number(schemaVersion),
        admin_setup_claimed: Boolean(adminSetupClaimed),
        payload_json: String(payloadJson),
        sha256: String(sha256),
        account_count: Number(accountCount),
        updated_at: new Date(),
      });
      return { rows: [] };
    }

    if (normalized.startsWith('INSERT INTO medivision_backups')) {
      const [backupId, tag, sha256, accountCount, payloadJson] = params;
      this.backupTable.set(String(backupId), {
        backup_id: String(backupId),
        tag: String(tag),
        sha256: String(sha256),
        account_count: Number(accountCount),
        payload_json: String(payloadJson),
        created_at: new Date(),
      });
      return { rows: [] };
    }

    if (normalized.includes('FROM medivision_backups') && normalized.includes('ORDER BY created_at DESC')) {
      const limit = Number(params[0] ?? 20);
      const rows = Array.from(this.backupTable.values())
        .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
        .slice(0, limit);
      return { rows: rows as unknown as Row[] };
    }

    if (normalized.includes('FROM medivision_backups') && normalized.includes('WHERE backup_id = $1')) {
      const row = this.backupTable.get(String(params[0] ?? ''));
      return { rows: row ? ([row] as unknown as Row[]) : [] };
    }

    throw new Error(`Unsupported mock SQL query: ${normalized.slice(0, 80)}`);
  }

  async connect(): Promise<SqlClientLike> {
    let snapshot: Map<string, StateRow> | null = null;
    return {
      query: async <Row = Record<string, unknown>>(text: string, params: unknown[] = []) => {
        const sql = text.trim().toUpperCase();
        if (sql === 'BEGIN') {
          snapshot = new Map(Array.from(this.stateTable.entries()).map(([k, v]) => [k, { ...v }]));
          return { rows: [] };
        }
        if (sql === 'COMMIT') {
          if (this.failNextCommit) {
            this.failNextCommit = false;
            throw new Error('Simulated transaction commit failure');
          }
          snapshot = null;
          return { rows: [] };
        }
        if (sql === 'ROLLBACK') {
          if (snapshot) {
            this.stateTable = snapshot;
            snapshot = null;
          }
          return { rows: [] };
        }
        return this.query<Row>(text, params);
      },
      release: () => undefined,
    };
  }

  async end(): Promise<void> {
    this.closed = true;
  }
}

function buildSampleStoreWithThreeAccounts(): PersistentDatabaseShape {
  const store = createEmptyDatabase();
  store.adminSetupClaimed = true;
  const now = '2026-12-20T10:00:00.000Z';
  store.accounts = [
    {
      uid: 'adm-eb005bb3dbc3',
      username: 'admin',
      email: 'admin@clinic.example',
      displayName: 'Clinic Admin',
      role: 'ADMIN',
      status: 'active',
      permissions: ['preventive_access', 'risk_assessment', 'analytics_access', 'dataset_access'],
      passwordSalt: '00112233445566778899aabbccddeeff',
      passwordHashHex: 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
      sessionVersion: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      uid: 'pro-50dd1c5c0559',
      email: 'doctor@clinic.example',
      displayName: 'Dr. Arjun Kumar',
      role: 'HEALTHCARE_PROFESSIONAL',
      status: 'active',
      permissions: ['preventive_access', 'risk_assessment', 'consultations_access'],
      passwordSalt: '112233445566778899aabbccddeeff00',
      passwordHashHex: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      professionalDetails: {
        licenseNumber: 'MCI-44112',
        specialty: 'Internal Medicine',
        institution: 'MediVision Clinic',
        yearsExperience: 12,
      },
      sessionVersion: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      uid: 'pat-b674aadc9802',
      email: 'patient@clinic.example',
      displayName: 'Rahul Verma',
      role: 'USER',
      status: 'active',
      permissions: ['preventive_access', 'risk_assessment', 'history_access', 'consultations_access'],
      passwordSalt: '2233445566778899aabbccddeeff0011',
      passwordHashHex: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
      patientProfile: {
        heightCm: 174,
        weightKg: 71,
        bloodGroup: 'B+',
      },
      sessionVersion: 2,
      createdAt: now,
      updatedAt: now,
    },
  ];
  store.healthHistory = [
    {
      id: 'hist-001',
      ownerId: 'pat-b674aadc9802',
      category: 'preventive',
      title: 'Preventive Care Checklist',
      summary: 'Annual metabolic checklist created (4 topics)',
      createdAt: now,
    },
  ];
  return store;
}

test('postgresStore: schema creation, ACID upsert, SHA-256 verification, container-rebuild hydration, and backup/restore', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'medivision-pg-test-'));
  const localStorePath = path.join(tmpRoot, 'store.json');
  const pool = new InMemoryMockPgPool();

  const prevDisable = process.env.MEDIVISION_DISABLE_DISK_PERSIST;
  const prevDbUrl = process.env.DATABASE_URL;
  process.env.MEDIVISION_DISABLE_DISK_PERSIST = '0';
  delete process.env.DATABASE_URL;

  try {
    // 1. Without DATABASE_URL, honest status indicates local JSON ephemeral fallback
    const offlineStatus = getStoragePersistenceStatus();
    assert.equal(offlineStatus.provider, 'local_json_ephemeral_fallback');
    assert.equal(offlineStatus.permanentRemoteConnected, false);

    // 2. Schema DDL runs cleanly
    await ensurePostgresSchema(pool);
    assert.equal(pool.ddlExecuted.length, 2);

    // 3. Initial local store -> migrates all 3 accounts verbatim to PostgreSQL with verified SHA-256
    const initialStore = buildSampleStoreWithThreeAccounts();
    saveStoreToDisk(initialStore, localStorePath);

    let memoryState = loadStoreFromDisk(localStorePath);
    const migRes = await reconcileAndMigrateStorage({
      pool,
      localStorePath,
      applyToMemory: (next) => {
        memoryState = next;
      },
      getMemorySnapshot: () => memoryState,
    });
    assert.equal(migRes.action, 'migrated_local_to_postgres');
    assert.equal(migRes.accountCount, 3);

    const readBack = await readPrimaryStateFromPostgres(pool);
    assert.equal(readBack.exists, true);
    assert.equal(readBack.sha256, migRes.sha256);
    assert.deepEqual(
      readBack.data?.accounts.map((a) => ({
        uid: a.uid,
        email: a.email,
        salt: a.passwordSalt,
        hash: a.passwordHashHex,
        role: a.role,
        sessionVersion: a.sessionVersion,
      })),
      initialStore.accounts.map((a) => ({
        uid: a.uid,
        email: a.email,
        salt: a.passwordSalt,
        hash: a.passwordHashHex,
        role: a.role,
        sessionVersion: a.sessionVersion,
      })),
    );

    // 4. Backup & restore + tamper rejection
    const bak = await createPostgresBackup(pool, initialStore, 'pre-edit');
    const backups = await listPostgresBackups(pool);
    assert.ok(backups.some((b) => b.backupId === bak.backupId && b.accountCount === 3));

    const mutated = structuredClone(initialStore);
    mutated.accounts = mutated.accounts.slice(0, 1);
    await writeStateTransaction(pool, mutated);
    assert.equal((await readPrimaryStateFromPostgres(pool)).data?.accounts.length, 1);

    const restored = await restorePostgresBackupById(pool, bak.backupId);
    assert.equal(restored.counts.accounts, 3);
    assert.equal((await readPrimaryStateFromPostgres(pool)).data?.accounts.length, 3);

    // Simulated rollback on failed commit preserves previous 3 accounts
    pool.failNextCommit = true;
    await assert.rejects(() => writeStateTransaction(pool, mutated), /Simulated transaction commit failure/);
    assert.equal((await readPrimaryStateFromPostgres(pool)).data?.accounts.length, 3);

    // Corrupted checksum triggers rejection
    const row = pool.stateTable.get('primary')!;
    const originalSha = row.sha256;
    row.sha256 = 'deadbeef';
    await assert.rejects(() => readPrimaryStateFromPostgres(pool), /SHA-256 verification failed/);
    row.sha256 = originalSha;

    // 5. Simulate container wipe (empty disk path) -> initPersistentStorage hydrates all 3 accounts from PostgreSQL
    const rebuiltDiskPath = path.join(tmpRoot, 'rebuilt-container', 'store.json');
    let rebuiltMemory = createEmptyDatabase();
    const status = await initPersistentStorage({
      localStorePath: rebuiltDiskPath,
      customPool: pool,
      applyToMemory: (next) => {
        rebuiltMemory = next;
      },
      getMemorySnapshot: () => rebuiltMemory,
    });
    assert.equal(status.provider, 'postgresql_remote');
    assert.equal(status.permanentRemoteConnected, true);
    assert.equal(rebuiltMemory.accounts.length, 3);
    assert.equal(rebuiltMemory.adminSetupClaimed, true);
    assert.equal(fs.existsSync(rebuiltDiskPath), true);

    const hydratedDisk = loadStoreFromDisk(rebuiltDiskPath);
    assert.equal(hydratedDisk.accounts.length, 3);
    assert.equal(hydratedDisk.accounts[2].sessionVersion, 2);

    // 6. Post-save dual-write hook automatically persists updates to PostgreSQL
    const updatedStore = structuredClone(rebuiltMemory);
    updatedStore.healthHistory.push({
      id: 'hist-002',
      ownerId: 'pat-b674aadc9802',
      category: 'nutrition',
      title: 'South Indian Metabolic Plan',
      summary: 'South Indian metabolic plan saved (1850 kcal)',
      createdAt: '2026-12-20T12:00:00.000Z',
    });
    saveStoreToDisk(updatedStore, rebuiltDiskPath);
    await flushPostgresSync();

    const remoteAfterSave = await readPrimaryStateFromPostgres(pool);
    assert.equal(remoteAfterSave.data?.healthHistory.length, 2);
    assert.equal(
      remoteAfterSave.sha256,
      computePayloadSha256(JSON.stringify(updatedStore, null, 2)),
    );
  } finally {
    await shutdownPersistentStorage();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    if (prevDisable === undefined) delete process.env.MEDIVISION_DISABLE_DISK_PERSIST;
    else process.env.MEDIVISION_DISABLE_DISK_PERSIST = prevDisable;
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
  }
});
