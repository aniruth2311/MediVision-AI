import fs from 'node:fs';
import path from 'node:path';
import type { PersistentDatabaseShape, StoreRecordCounts } from './store.js';
import { summarizeStoreCounts, validateStoreShape } from './store.js';

/**
 * INACTIVE FUTURE FIRESTORE ADAPTER
 *
 * Notice:
 * - Current Firebase project uses Starter Tier (no-cost) with IAM restrictions
 *   blocking server-side Firebase Admin SDK Firestore reads/writes.
 * - Custom scrypt password hashing + HMAC-SHA256 Bearer authentication remains
 *   the active authentication mechanism and MUST NOT be replaced by Firebase Auth.
 * - Therefore this adapter performs ZERO network calls, does NOT import or
 *   initialize firebase-admin, and remains strictly INACTIVE until a paid/IAM-enabled
 *   project or server-compatible auth bridge is explicitly approved by the owner.
 */

export const FIRESTORE_ADAPTER_ACTIVE = false as const;

export interface FirestoreAdapterStatus {
  active: false;
  projectId: string | null;
  firestoreDatabaseId: string | null;
  authMode: 'custom_scrypt_hmac_preserved';
  reason: string;
  requirementsToActivate: string[];
}

export interface SanitizedUserDocument {
  uid: string;
  username?: string;
  displayName: string;
  role: string;
  status: string;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface MigrationDryRunCollectionPlan {
  collectionPath: string;
  documentCount: number;
  idField: string;
  piiIsolated: boolean;
  credentialsStripped: boolean;
}

export interface MigrationDryRunReport {
  adapterActive: false;
  executableNow: false;
  reason: string;
  sourceValid: boolean;
  validationErrors: string[];
  counts: StoreRecordCounts;
  collections: MigrationDryRunCollectionPlan[];
  totalPlannedDocuments: number;
}

export function getFirestoreAdapterStatus(): FirestoreAdapterStatus {
  let projectId: string | null = null;
  let firestoreDatabaseId: string | null = null;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      projectId = typeof raw.projectId === 'string' ? raw.projectId : null;
      firestoreDatabaseId = typeof raw.firestoreDatabaseId === 'string' ? raw.firestoreDatabaseId : null;
    }
  } catch {
    // Keep null metadata if config cannot be read
  }

  return {
    active: false,
    projectId,
    firestoreDatabaseId,
    authMode: 'custom_scrypt_hmac_preserved',
    reason:
      'Starter Tier IAM permissions block server-side Firebase Admin SDK Firestore access; local atomic JSON storage remains the active source of truth.',
    requirementsToActivate: [
      'Upgrade Firebase/Google Cloud project from Starter Tier or configure owner-managed IAM permissions (roles/datastore.user) for server service account.',
      'Preserve custom scrypt password hashing and HMAC-SHA256 Bearer session verification (or adopt an approved server-to-Firestore credential bridge without replacing user login).',
      'Update firestore.rules and deploy indexes for preventivePlans, savedMedicines, savedExercises, savedDietPlans, consultations/messages, and analyticsEvents.',
      'Run verified dry-run count checks and idempotent batched migration before switching active reads/writes.',
    ],
  };
}

/**
 * Strips passwordSalt and passwordHashHex before any future Firestore user document export.
 * Authentication credentials never leave server-side verification storage.
 */
export function toFirestoreSafeUserProfile(
  account: PersistentDatabaseShape['accounts'][number],
): SanitizedUserDocument {
  return {
    uid: account.uid,
    ...(account.username ? { username: account.username } : {}),
    displayName: account.displayName,
    role: account.role,
    status: account.status,
    permissions: [...account.permissions],
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
    ...(account.lastLoginAt ? { lastLoginAt: account.lastLoginAt } : {}),
  };
}

/**
 * Builds an offline, read-only Firestore migration dry-run plan without any database calls.
 */
export function buildFirestoreMigrationDryRunReport(data: PersistentDatabaseShape): MigrationDryRunReport {
  const validation = validateStoreShape(data);
  const counts = summarizeStoreCounts(data);

  const collections: MigrationDryRunCollectionPlan[] = [
    {
      collectionPath: 'users/{uid}',
      documentCount: counts.accounts,
      idField: 'uid',
      piiIsolated: true,
      credentialsStripped: true,
    },
    {
      collectionPath: 'users/{uid}/private/profile',
      documentCount: counts.accounts,
      idField: 'uid',
      piiIsolated: true,
      credentialsStripped: true,
    },
    {
      collectionPath: 'activity_logs/{id}',
      documentCount: counts.auditLogs,
      idField: 'id',
      piiIsolated: false,
      credentialsStripped: true,
    },
    {
      collectionPath: 'health_history/{id}',
      documentCount: counts.healthHistory,
      idField: 'id',
      piiIsolated: true,
      credentialsStripped: true,
    },
    {
      collectionPath: 'risk_predictions/{id}',
      documentCount: counts.assessments,
      idField: 'id',
      piiIsolated: true,
      credentialsStripped: true,
    },
    {
      collectionPath: 'preventive_plans/{id}',
      documentCount: counts.preventivePlans,
      idField: 'id',
      piiIsolated: true,
      credentialsStripped: true,
    },
    {
      collectionPath: 'saved_medicines/{id}',
      documentCount: counts.savedMedicines,
      idField: 'id',
      piiIsolated: true,
      credentialsStripped: true,
    },
    {
      collectionPath: 'saved_exercises/{id}',
      documentCount: counts.savedExercises,
      idField: 'id',
      piiIsolated: true,
      credentialsStripped: true,
    },
    {
      collectionPath: 'saved_diet_plans/{id}',
      documentCount: counts.savedDietPlans,
      idField: 'id',
      piiIsolated: true,
      credentialsStripped: true,
    },
    {
      collectionPath: 'consultations/{id}',
      documentCount: counts.consultations,
      idField: 'id',
      piiIsolated: true,
      credentialsStripped: true,
    },
    {
      collectionPath: 'consultations/{consultationId}/messages/{id}',
      documentCount: counts.messages,
      idField: 'id',
      piiIsolated: true,
      credentialsStripped: true,
    },
    {
      collectionPath: 'analytics_events/{id}',
      documentCount: counts.analyticsEvents,
      idField: 'id',
      piiIsolated: false,
      credentialsStripped: true,
    },
  ];

  const totalPlannedDocuments = collections.reduce((sum, c) => sum + c.documentCount, 0);

  return {
    adapterActive: false,
    executableNow: false,
    reason: getFirestoreAdapterStatus().reason,
    sourceValid: validation.valid,
    validationErrors: validation.errors,
    counts,
    collections,
    totalPlannedDocuments,
  };
}

export function assertFirestoreAdapterInactive(): void {
  if (FIRESTORE_ADAPTER_ACTIVE) {
    throw new Error('Unexpected adapter state.');
  }
}
