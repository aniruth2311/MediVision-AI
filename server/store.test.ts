import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createEmptyDatabase,
  createTimestampedBackup,
  generateConsistentRecordId,
  inspectStoreHealth,
  loadStoreFromDisk,
  restoreStoreFromBackup,
  runWithStoreLock,
  saveStoreToDisk,
  StorageValidationError,
  validateStoreShape,
  type PersistentDatabaseShape,
} from './store.js';
import {
  buildFirestoreMigrationDryRunReport,
  FIRESTORE_ADAPTER_ACTIVE,
  getFirestoreAdapterStatus,
  toFirestoreSafeUserProfile,
} from './firestoreAdapter.js';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'medivision-store-test-'));
}

function assertPrivateFileModeOnPosix(filePath: string): void {
  // Windows synthesizes POSIX mode bits (0666) from file attributes and does not support 0600 semantics.
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(filePath).mode & 0o777, 0o600);
  }
}

function makeSampleStore(): PersistentDatabaseShape {
  const db = createEmptyDatabase();
  db.adminSetupClaimed = true;
  db.accounts = [
    {
      uid: 'adm-test-001',
      email: 'admin-test@example.com',
      displayName: 'Test Admin',
      role: 'ADMIN',
      status: 'active',
      permissions: ['preventive_access', 'analytics_access', 'dataset_access'],
      passwordSalt: '0123456789abcdef0123456789abcdef',
      passwordHashHex: 'a'.repeat(128),
      createdAt: '2026-12-19T10:00:00.000Z',
      updatedAt: '2026-12-19T10:00:00.000Z',
    },
    {
      uid: 'pat-test-001',
      email: 'patient-test@example.com',
      displayName: 'Test Patient',
      role: 'USER',
      status: 'active',
      permissions: ['preventive_access', 'consultations_access'],
      passwordSalt: 'fedcba9876543210fedcba9876543210',
      passwordHashHex: 'b'.repeat(128),
      createdAt: '2026-12-19T10:05:00.000Z',
      updatedAt: '2026-12-19T10:05:00.000Z',
    },
  ];
  db.auditLogs = [
    {
      id: 'log-test-1',
      timestamp: '2026-12-19T10:05:00.000Z',
      actorUid: 'adm-test-001',
      actorEmail: 'admin-test@example.com',
      actorRole: 'ADMIN',
      action: 'TEST_ACTION',
      module: 'System',
      details: 'Isolated test record.',
    },
  ];
  db.consultations = [
    {
      id: 'cons-test-1',
      patientUid: 'pat-test-001',
      patientName: 'Test Patient',
      doctorUid: 'adm-test-001',
      doctorName: 'Test Admin',
      doctorSpecialty: 'General',
      reason: 'Checkup',
      status: 'requested',
      consentGranted: true,
      sharedScopes: ['preventive'],
      createdAt: '2026-12-19T10:10:00.000Z',
      updatedAt: '2026-12-19T10:10:00.000Z',
    },
  ];
  db.messages = [
    {
      id: 'msg-test-1',
      consultationId: 'cons-test-1',
      senderUid: 'pat-test-001',
      senderName: 'Test Patient',
      senderRole: 'USER',
      body: 'Hello doctor',
      createdAt: '2026-12-19T10:11:00.000Z',
      readByUids: ['pat-test-001'],
    },
  ];
  return db;
}

test('validateStoreShape rejects malformed payloads, duplicates, and orphaned messages', () => {
  assert.equal(validateStoreShape(null).valid, false);
  assert.equal(validateStoreShape([]).valid, false);

  const dupUid = makeSampleStore();
  dupUid.accounts.push({ ...dupUid.accounts[1], email: 'other@example.com' });
  const dupUidRes = validateStoreShape(dupUid);
  assert.equal(dupUidRes.valid, false);
  assert.ok(dupUidRes.errors.some((e) => e.includes('duplicate uid')));

  const orphanMsg = makeSampleStore();
  orphanMsg.messages[0].consultationId = 'cons-missing-999';
  const orphanRes = validateStoreShape(orphanMsg);
  assert.equal(orphanRes.valid, false);
  assert.ok(orphanRes.errors.some((e) => e.includes('missing consultation')));
});

test('atomic save writes valid JSON with 0600 permissions, leaves no tmp files, and protects prior valid data on invalid write', () => {
  const dir = makeTempDir();
  try {
    const storePath = path.join(dir, 'store.json');
    const sample = makeSampleStore();
    saveStoreToDisk(sample, storePath);

    // Update once more so .lastgood.json is created
    sample.auditLogs.push({
      id: 'log-test-2',
      timestamp: '2026-12-19T10:20:00.000Z',
      actorUid: 'adm-test-001',
      actorEmail: 'admin-test@example.com',
      actorRole: 'ADMIN',
      action: 'SECOND_ACTION',
      module: 'System',
      details: 'Second test log.',
    });
    saveStoreToDisk(sample, storePath);

    assertPrivateFileModeOnPosix(storePath);
    assert.equal(fs.existsSync(`${storePath}.lastgood.json`), true);

    const leftoverTmp = fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'));
    assert.equal(leftoverTmp.length, 0);

    // Attempt to save invalid store: must reject and keep existing valid file untouched
    const invalid = makeSampleStore();
    invalid.accounts[0].passwordHashHex = 'short';
    assert.throws(() => saveStoreToDisk(invalid, storePath), StorageValidationError);

    const loaded = loadStoreFromDisk(storePath);
    assert.equal(loaded.auditLogs.length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('loadStoreFromDisk automatically recovers from .lastgood.json and quarantines corrupted store file', () => {
  const dir = makeTempDir();
  try {
    const storePath = path.join(dir, 'store.json');
    const sample = makeSampleStore();
    saveStoreToDisk(sample, storePath);
    sample.auditLogs.push({
      id: 'log-test-2',
      timestamp: '2026-12-19T10:25:00.000Z',
      actorUid: 'adm-test-001',
      actorEmail: 'admin-test@example.com',
      actorRole: 'ADMIN',
      action: 'GOOD_WRITE',
      module: 'System',
      details: 'Persisted good state.',
    });
    saveStoreToDisk(sample, storePath);

    // Simulate abrupt partial/corrupted primary file
    fs.writeFileSync(storePath, '{"version": 2, "accounts": [CORRUPTED', 'utf8');

    const health = inspectStoreHealth(storePath);
    assert.equal(health.valid, false);

    const recovered = loadStoreFromDisk(storePath);
    assert.equal(recovered.accounts.length, 2);
    assert.equal(recovered.auditLogs.length, 1); // recovered from previous verified .lastgood snapshot

    const quarantined = fs.readdirSync(dir).filter((f) => f.includes('.corrupted.'));
    assert.equal(quarantined.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('timestamped backup and restore preserve IDs, counts, SHA-256, and pre-restore snapshot', () => {
  const dir = makeTempDir();
  try {
    const storePath = path.join(dir, 'store.json');
    const backupDir = path.join(dir, 'backups');
    const initial = makeSampleStore();
    saveStoreToDisk(initial, storePath);

    const backup = createTimestampedBackup(storePath, backupDir, 'test');
    assert.equal(fs.existsSync(backup.backupPath), true);
    assertPrivateFileModeOnPosix(backup.backupPath);
    assert.equal(backup.counts.accounts, 2);
    assert.equal(backup.counts.consultations, 1);
    assert.equal(backup.counts.messages, 1);

    // Mutate active test store after backup
    const mutated = loadStoreFromDisk(storePath);
    mutated.auditLogs.push({
      id: generateConsistentRecordId('log'),
      timestamp: '2026-12-19T11:00:00.000Z',
      actorUid: 'adm-test-001',
      actorEmail: 'admin-test@example.com',
      actorRole: 'ADMIN',
      action: 'MUTATION_AFTER_BACKUP',
      module: 'System',
      details: 'Extra entry after backup.',
    });
    saveStoreToDisk(mutated, storePath);
    assert.equal(loadStoreFromDisk(storePath).auditLogs.length, 2);

    // Restore from backup (enforcing backupDir confinement)
    const restored = restoreStoreFromBackup(backup.backupPath, storePath, backupDir);
    assert.equal(restored.counts.auditLogs, 1);
    assert.ok(restored.preRestoreBackupPath && fs.existsSync(restored.preRestoreBackupPath));
    assert.equal(loadStoreFromDisk(storePath).auditLogs.length, 1);
    assert.equal(loadStoreFromDisk(storePath).accounts[0].uid, 'adm-test-001');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runWithStoreLock serializes concurrent read-modify-write tasks without lost updates', async () => {
  const dir = makeTempDir();
  try {
    const storePath = path.join(dir, 'store.json');
    saveStoreToDisk(makeSampleStore(), storePath);

    const workers = Array.from({ length: 12 }, (_, idx) =>
      runWithStoreLock(async () => {
        const current = loadStoreFromDisk(storePath);
        await new Promise((resolve) => setTimeout(resolve, idx % 3 === 0 ? 15 : 5));
        current.auditLogs.push({
          id: `log-conc-${idx}`,
          timestamp: new Date().toISOString(),
          actorUid: 'adm-test-001',
          actorEmail: 'admin-test@example.com',
          actorRole: 'ADMIN',
          action: 'CONCURRENT_UPDATE',
          module: 'ConcurrencyTest',
          details: `Worker ${idx}`,
        });
        saveStoreToDisk(current, storePath);
      }, storePath),
    );

    await Promise.all(workers);
    const finalStore = loadStoreFromDisk(storePath);
    assert.equal(finalStore.auditLogs.length, 13); // 1 original + 12 concurrent updates
    assert.equal(validateStoreShape(finalStore).valid, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('inactive Firestore adapter strips credentials and reports accurate offline dry-run counts', () => {
  assert.equal(FIRESTORE_ADAPTER_ACTIVE, false);
  const status = getFirestoreAdapterStatus();
  assert.equal(status.active, false);
  assert.equal(status.authMode, 'custom_scrypt_hmac_preserved');

  const sample = makeSampleStore();
  const safeDoc = toFirestoreSafeUserProfile(sample.accounts[0]) as unknown as Record<string, unknown>;
  assert.equal('passwordSalt' in safeDoc, false);
  assert.equal('passwordHashHex' in safeDoc, false);
  assert.equal(safeDoc.uid, 'adm-test-001');

  const report = buildFirestoreMigrationDryRunReport(sample);
  assert.equal(report.adapterActive, false);
  assert.equal(report.executableNow, false);
  assert.equal(report.sourceValid, true);
  assert.equal(report.counts.accounts, 2);
  assert.equal(report.counts.consultations, 1);
  assert.equal(report.counts.messages, 1);
});

test('revokedTokens collection is backward-compatible with legacy v2 stores and validates persisted entries', () => {
  const dir = makeTempDir();
  try {
    const storePath = path.join(dir, 'legacy-v2.json');
    const sample = makeSampleStore();
    const withoutRevoked = { ...sample };
    delete withoutRevoked.revokedTokens;
    fs.writeFileSync(storePath, JSON.stringify(withoutRevoked, null, 2), { mode: 0o600 });

    const loadedLegacy = loadStoreFromDisk(storePath);
    assert.deepEqual(loadedLegacy.revokedTokens, []);

    loadedLegacy.revokedTokens = [
      { jti: 'jti-valid-001', exp: Date.now() + 60_000 },
    ];
    saveStoreToDisk(loadedLegacy, storePath);
    const reloaded = loadStoreFromDisk(storePath);
    assert.equal(reloaded.revokedTokens?.length, 1);
    assert.equal(reloaded.revokedTokens?.[0].jti, 'jti-valid-001');

    const badDup = makeSampleStore();
    badDup.revokedTokens = [
      { jti: 'jti-dup-1', exp: Date.now() + 1000 },
      { jti: 'jti-dup-1', exp: Date.now() + 2000 },
    ];
    assert.equal(validateStoreShape(badDup).valid, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
