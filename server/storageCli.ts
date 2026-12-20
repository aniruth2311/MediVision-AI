import path from 'node:path';
import {
  createTimestampedBackup,
  getDefaultBackupDir,
  getStorePath,
  inspectStoreHealth,
  loadStoreFromDisk,
  restoreStoreFromBackup,
  saveStoreToDisk,
} from './store.js';
import {
  buildFirestoreMigrationDryRunReport,
  getFirestoreAdapterStatus,
} from './firestoreAdapter.js';
import {
  createPgPoolFromEnv,
  createPostgresBackup,
  ensurePostgresSchema,
  getPostgresConnectionString,
  listPostgresBackups,
  readPrimaryStateFromPostgres,
  reconcileAndMigrateStorage,
  restorePostgresBackupById,
} from './postgresStore.js';

async function main(): Promise<void> {
  const [, , command = 'verify', arg1] = process.argv;
  const storePath = getStorePath();
  const backupDir = getDefaultBackupDir(storePath);

  if (command === 'verify') {
    const health = inspectStoreHealth(storePath);
    console.log(
      JSON.stringify(
        {
          action: 'verify',
          storePath: health.storePath,
          exists: health.exists,
          valid: health.valid,
          version: health.version,
          adminSetupClaimed: health.adminSetupClaimed,
          bytes: health.bytes,
          sha256: health.sha256,
          counts: health.counts,
          errorCount: health.errors.length,
          warningCount: health.warnings.length,
          errors: health.errors,
          warnings: health.warnings,
        },
        null,
        2,
      ),
    );
    if (!health.valid) process.exitCode = 1;
    return;
  }

  if (command === 'backup') {
    const tag = arg1 ? arg1.slice(0, 24) : 'cli';
    const result = createTimestampedBackup(storePath, backupDir, tag);
    console.log(
      JSON.stringify(
        {
          action: 'backup',
          backupPath: result.backupPath,
          sha256: result.sha256,
          bytes: result.bytes,
          createdAt: result.createdAt,
          counts: result.counts,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (command === 'restore') {
    if (!arg1) {
      console.error('Usage: npx tsx server/storageCli.ts restore <backup-file-path>');
      process.exitCode = 1;
      return;
    }
    const candidate = path.isAbsolute(arg1) ? arg1 : path.resolve(process.cwd(), arg1);
    const result = restoreStoreFromBackup(candidate, storePath);
    console.log(
      JSON.stringify(
        {
          action: 'restore',
          restoredPath: result.restoredPath,
          backupSourcePath: result.backupSourcePath,
          preRestoreBackupPath: result.preRestoreBackupPath,
          sha256: result.sha256,
          counts: result.counts,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (command === 'dry-run-firestore') {
    const store = loadStoreFromDisk(storePath);
    const status = getFirestoreAdapterStatus();
    const report = buildFirestoreMigrationDryRunReport(store);
    console.log(
      JSON.stringify(
        {
          action: 'dry-run-firestore',
          status,
          report,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (
    command === 'migrate-postgres' ||
    command === 'verify-postgres' ||
    command === 'backup-postgres' ||
    command === 'restore-postgres'
  ) {
    const connStr = getPostgresConnectionString();
    if (!connStr) {
      console.error('DATABASE_URL is not set. Configure a PostgreSQL connection string before running remote commands.');
      process.exitCode = 1;
      return;
    }
    const pool = createPgPoolFromEnv(connStr);
    try {
      await ensurePostgresSchema(pool);
      if (command === 'migrate-postgres') {
        let memoryCopy = loadStoreFromDisk(storePath);
        const result = await reconcileAndMigrateStorage({
          pool,
          localStorePath: storePath,
          applyToMemory: (next) => {
            memoryCopy = next;
          },
          getMemorySnapshot: () => memoryCopy,
        });
        console.log(JSON.stringify({ command, ...result }, null, 2));
      } else if (command === 'verify-postgres') {
        const primary = await readPrimaryStateFromPostgres(pool);
        const backups = await listPostgresBackups(pool, 10);
        console.log(
          JSON.stringify(
            {
              action: command,
              exists: primary.exists,
              sha256: primary.sha256,
              updatedAt: primary.updatedAt,
              accountCount: primary.data?.accounts.length ?? 0,
              recentBackups: backups,
            },
            null,
            2,
          ),
        );
      } else if (command === 'backup-postgres') {
        const store = loadStoreFromDisk(storePath);
        const bak = await createPostgresBackup(pool, store, arg1 || 'cli');
        console.log(JSON.stringify({ action: command, ...bak }, null, 2));
      } else if (command === 'restore-postgres') {
        if (!arg1) {
          console.error('Usage: npx tsx server/storageCli.ts restore-postgres <backup-id>');
          process.exitCode = 1;
          return;
        }
        const restored = await restorePostgresBackupById(pool, arg1);
        saveStoreToDisk(restored.data, storePath);
        console.log(JSON.stringify({ action: command, sha256: restored.sha256, counts: restored.counts }, null, 2));
      }
    } finally {
      await pool.end();
    }
    return;
  }

  console.error(
    'Unknown command. Supported commands: verify | backup | restore <path> | dry-run-firestore | migrate-postgres | verify-postgres | backup-postgres | restore-postgres <id>',
  );
  process.exitCode = 1;
}

void main();
