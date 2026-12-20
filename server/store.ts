import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AccountStatus,
  PatientProfileDetails,
  PermissionKey,
  ProfessionalDetails,
  UserRole,
} from '../src/lib/authTypes.js';
import type { AnalyticsEventRecord } from '../src/lib/analyticsLogic.js';
import type { GeneratedPreventivePlan, PreventivePlanInput } from '../src/lib/preventivePlanner.js';

export interface PersistedAccountRecord {
  uid: string;
  username?: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
  permissions: PermissionKey[];
  passwordSalt: string;
  passwordHashHex: string;
  patientProfile?: PatientProfileDetails;
  professionalDetails?: ProfessionalDetails;
  sessionVersion?: number;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface PersistedAuditLog {
  id: string;
  timestamp: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  module: string;
  targetUid?: string;
  details: string;
}

export interface PersistedHealthHistoryItem {
  id: string;
  ownerId: string;
  category:
    | 'assessment'
    | 'preventive'
    | 'imaging'
    | 'medicine'
    | 'fitness'
    | 'nutrition'
    | 'profile'
    | 'consultation';
  title: string;
  summary: string;
  createdAt: string;
}

export interface PersistedAssessmentRecord {
  id: string;
  ownerId: string;
  assessmentId: string;
  title: string;
  category: string;
  scoreLabel: string;
  riskBand: 'low' | 'moderate' | 'elevated';
  methodology: string;
  summary: string;
  contributingFactors: { factor: string; detail: string; impact: string }[];
  recommendations: string[];
  monitoringGuidance: string[];
  escalationAdvice: string;
  inputsSummary: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface SavedPreventivePlanRecord {
  id: string;
  ownerId: string;
  input: PreventivePlanInput;
  plan: GeneratedPreventivePlan;
  professionalNotes?: {
    id: string;
    authorUid: string;
    authorName: string;
    note: string;
    createdAt: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface SavedMedicineRecord {
  id: string;
  ownerId: string;
  question: string;
  answer: string;
  safetyContext: {
    age?: string;
    allergies?: string;
    conditions?: string;
    pregnancyStatus?: string;
    currentMedications?: string;
  };
  references: { id: string; title: string; source: string; year: string; url: string }[];
  createdAt: string;
}

export interface SavedExerciseRecord {
  id: string;
  ownerId: string;
  name: string;
  goal: string;
  fitnessLevel: string;
  intensity: string;
  duration: string;
  frequency: string;
  instructions: string;
  precautions: string;
  recoveryGuidance: string;
  equipment: string;
  createdAt: string;
}

export interface SavedDietPlanRecord {
  id: string;
  ownerId: string;
  title: string;
  regionStyle: string;
  preference: string;
  goal: string;
  estimatedCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  meals: { mealTime: string; title: string; items: string[]; estimatedKcal: number; proteinG: number }[];
  notes: string[];
  allergiesAvoided: string;
  conditionsConsidered: string;
  createdAt: string;
}

export type ConsultationStatus = 'requested' | 'accepted' | 'declined' | 'closed';

export type SharedDataScope =
  | 'profile'
  | 'assessments'
  | 'preventive'
  | 'medicines'
  | 'exercises'
  | 'nutrition';

export interface ConsultationRecord {
  id: string;
  patientUid: string;
  patientName: string;
  doctorUid: string;
  doctorName: string;
  doctorSpecialty: string;
  reason: string;
  status: ConsultationStatus;
  consentGranted: boolean;
  sharedScopes: SharedDataScope[];
  declineReason?: string;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
}

export interface ConsultationMessageRecord {
  id: string;
  consultationId: string;
  senderUid: string;
  senderName: string;
  senderRole: 'USER' | 'HEALTHCARE_PROFESSIONAL';
  body: string;
  createdAt: string;
  readByUids: string[];
}

export interface GlobalIndicatorDataPoint {
  code: string;
  name: string;
  year: string;
  value: number;
}

export interface GlobalIndicatorSeries {
  indicatorId: string;
  indicatorName: string;
  category: string;
  unit: string;
  source: string;
  sourceUrl: string;
  lastUpdated: string;
  retrievedAt: string;
  latestYear: string;
  coverage: string;
  methodNotes: string;
  status: 'live' | 'cached' | 'unavailable';
  error?: string;
  points: GlobalIndicatorDataPoint[];
}

export interface GlobalHealthCacheShape {
  fetchedAtMs: number;
  fetchedAt: string;
  indicators: GlobalIndicatorSeries[];
  regionalIndicators: GlobalIndicatorSeries[];
}

export interface PersistedRevokedTokenRecord {
  jti: string;
  exp: number;
}

export interface PersistedResetTokenRecord {
  id: string;
  uid: string;
  email: string;
  codeHashHex: string;
  linkTokenHashHex: string;
  exp: number;
  attempts: number;
  verifiedAt?: string;
  used: boolean;
  createdAt: string;
}

export interface PersistentDatabaseShape {
  version: number;
  adminSetupClaimed: boolean;
  accounts: PersistedAccountRecord[];
  auditLogs: PersistedAuditLog[];
  healthHistory: PersistedHealthHistoryItem[];
  assessments: PersistedAssessmentRecord[];
  preventivePlans: SavedPreventivePlanRecord[];
  savedMedicines: SavedMedicineRecord[];
  savedExercises: SavedExerciseRecord[];
  savedDietPlans: SavedDietPlanRecord[];
  consultations: ConsultationRecord[];
  messages: ConsultationMessageRecord[];
  analyticsEvents: AnalyticsEventRecord[];
  revokedTokens?: PersistedRevokedTokenRecord[];
  passwordResetTokens?: PersistedResetTokenRecord[];
  globalHealthCache: GlobalHealthCacheShape | null;
}

export interface StoreRecordCounts {
  accounts: number;
  auditLogs: number;
  healthHistory: number;
  assessments: number;
  preventivePlans: number;
  savedMedicines: number;
  savedExercises: number;
  savedDietPlans: number;
  consultations: number;
  messages: number;
  analyticsEvents: number;
}

export interface StoreValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  counts: StoreRecordCounts;
}

export interface StoreBackupResult {
  backupPath: string;
  sha256: string;
  bytes: number;
  createdAt: string;
  counts: StoreRecordCounts;
}

export interface StoreRestoreResult {
  restoredPath: string;
  backupSourcePath: string;
  preRestoreBackupPath?: string;
  sha256: string;
  counts: StoreRecordCounts;
}

export interface StoreHealthReport {
  storePath: string;
  exists: boolean;
  valid: boolean;
  version: number;
  adminSetupClaimed: boolean;
  bytes: number;
  sha256: string | null;
  counts: StoreRecordCounts;
  errors: string[];
  warnings: string[];
}

export class StorageError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'StorageError';
    this.code = code;
  }
}

export class StorageValidationError extends StorageError {
  readonly validationErrors: string[];
  constructor(validationErrors: string[]) {
    super('STORAGE_VALIDATION_FAILED', `Storage validation failed: ${validationErrors.join('; ')}`);
    this.name = 'StorageValidationError';
    this.validationErrors = validationErrors;
  }
}

const DEFAULT_DB_DIR = path.resolve(process.cwd(), 'data');
const DEFAULT_DB_PATH = process.env.MEDIVISION_STORE_PATH
  ? path.resolve(process.env.MEDIVISION_STORE_PATH)
  : path.join(DEFAULT_DB_DIR, 'medivision-store.json');

const ALLOWED_ROLES = new Set<string>(['ADMIN', 'HEALTHCARE_PROFESSIONAL', 'USER', 'RESEARCHER', 'researcher']);
const ALLOWED_STATUSES = new Set<string>(['active', 'pending_approval', 'rejected', 'suspended']);
const SAFE_ID_PATTERN = /^[a-zA-Z0-9._-]+$/;

// In-process async FIFO write lock per resolved store path so concurrent async updates serialize cleanly.
const writeLocksByPath = new Map<string, Promise<void>>();
// Re-entrancy guard tracking synchronous write phase per path.
const activeSyncWrites = new Set<string>();
type PostSaveHook = (normalized: PersistentDatabaseShape, storePath: string) => void;
let postSaveHook: PostSaveHook | null = null;

export function registerPostSaveHook(hook: PostSaveHook | null): void {
  postSaveHook = hook;
}

export function createEmptyDatabase(): PersistentDatabaseShape {
  return {
    version: 2,
    adminSetupClaimed: false,
    accounts: [],
    auditLogs: [],
    healthHistory: [],
    assessments: [],
    preventivePlans: [],
    savedMedicines: [],
    savedExercises: [],
    savedDietPlans: [],
    consultations: [],
    messages: [],
    analyticsEvents: [],
    revokedTokens: [],
    passwordResetTokens: [],
    globalHealthCache: null,
  };
}

export function generateConsistentRecordId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'rec';
  return `${cleanPrefix}-${crypto.randomBytes(6).toString('hex')}`;
}

export function summarizeStoreCounts(data: Partial<PersistentDatabaseShape>): StoreRecordCounts {
  return {
    accounts: Array.isArray(data.accounts) ? data.accounts.length : 0,
    auditLogs: Array.isArray(data.auditLogs) ? data.auditLogs.length : 0,
    healthHistory: Array.isArray(data.healthHistory) ? data.healthHistory.length : 0,
    assessments: Array.isArray(data.assessments) ? data.assessments.length : 0,
    preventivePlans: Array.isArray(data.preventivePlans) ? data.preventivePlans.length : 0,
    savedMedicines: Array.isArray(data.savedMedicines) ? data.savedMedicines.length : 0,
    savedExercises: Array.isArray(data.savedExercises) ? data.savedExercises.length : 0,
    savedDietPlans: Array.isArray(data.savedDietPlans) ? data.savedDietPlans.length : 0,
    consultations: Array.isArray(data.consultations) ? data.consultations.length : 0,
    messages: Array.isArray(data.messages) ? data.messages.length : 0,
    analyticsEvents: Array.isArray(data.analyticsEvents) ? data.analyticsEvents.length : 0,
  };
}

function collectDuplicateIds(items: unknown[], key: string, label: string, errors: string[]): Set<string> {
  const seen = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') {
      errors.push(`${label}[${i}] must be an object.`);
      continue;
    }
    const idVal = item[key];
    if (typeof idVal !== 'string' || idVal.trim().length === 0 || !SAFE_ID_PATTERN.test(idVal)) {
      errors.push(`${label}[${i}] has an invalid or missing "${key}" identifier.`);
      continue;
    }
    if (seen.has(idVal)) {
      errors.push(`${label} contains duplicate ${key} "${idVal}".`);
    } else {
      seen.add(idVal);
    }
  }
  return seen;
}

export function validateStoreShape(raw: unknown): StoreValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      errors: ['Store payload must be a JSON object.'],
      warnings,
      counts: summarizeStoreCounts({}),
    };
  }

  const obj = raw as Partial<PersistentDatabaseShape>;
  if (typeof obj.version !== 'number' || !Number.isFinite(obj.version) || obj.version < 1) {
    errors.push('Invalid or missing schema version.');
  }

  const requiredArrays: (keyof StoreRecordCounts)[] = [
    'accounts',
    'auditLogs',
    'healthHistory',
    'assessments',
    'preventivePlans',
    'savedMedicines',
    'savedExercises',
    'savedDietPlans',
    'consultations',
    'messages',
    'analyticsEvents',
  ];

  for (const field of requiredArrays) {
    if (!Array.isArray(obj[field])) {
      errors.push(`Collection "${field}" must be an array.`);
    }
  }

  const counts = summarizeStoreCounts(obj);
  if (errors.length > 0) {
    return { valid: false, errors, warnings, counts };
  }

  const uidSet = collectDuplicateIds(obj.accounts!, 'uid', 'accounts', errors);
  const emailSet = new Set<string>();
  for (let i = 0; i < obj.accounts!.length; i++) {
    const acc = obj.accounts![i];
    if (!acc || typeof acc !== 'object') continue;
    if (typeof acc.email !== 'string' || !acc.email.includes('@')) {
      errors.push(`accounts[${i}] has invalid email.`);
    } else {
      const normalized = acc.email.trim().toLowerCase();
      if (emailSet.has(normalized)) {
        errors.push(`accounts contains duplicate email "${normalized}".`);
      }
      emailSet.add(normalized);
    }
    if (!ALLOWED_ROLES.has(String(acc.role))) {
      errors.push(`accounts[${i}] has unsupported role "${String(acc.role)}".`);
    }
    if (!ALLOWED_STATUSES.has(String(acc.status))) {
      errors.push(`accounts[${i}] has invalid status "${String(acc.status)}".`);
    }
    if (typeof acc.passwordSalt !== 'string' || acc.passwordSalt.length < 16) {
      errors.push(`accounts[${i}] is missing valid passwordSalt.`);
    }
    if (typeof acc.passwordHashHex !== 'string' || acc.passwordHashHex.length < 64) {
      errors.push(`accounts[${i}] is missing valid passwordHashHex.`);
    }
  }

  collectDuplicateIds(obj.auditLogs!, 'id', 'auditLogs', errors);
  collectDuplicateIds(obj.healthHistory!, 'id', 'healthHistory', errors);
  collectDuplicateIds(obj.assessments!, 'id', 'assessments', errors);
  collectDuplicateIds(obj.preventivePlans!, 'id', 'preventivePlans', errors);
  collectDuplicateIds(obj.savedMedicines!, 'id', 'savedMedicines', errors);
  collectDuplicateIds(obj.savedExercises!, 'id', 'savedExercises', errors);
  collectDuplicateIds(obj.savedDietPlans!, 'id', 'savedDietPlans', errors);
  const consultationIds = collectDuplicateIds(obj.consultations!, 'id', 'consultations', errors);
  collectDuplicateIds(obj.messages!, 'id', 'messages', errors);
  collectDuplicateIds(obj.analyticsEvents!, 'id', 'analyticsEvents', errors);

  // Check referential integrity (warnings for historical deleted accounts, errors for orphaned messages)
  for (const cons of obj.consultations!) {
    if (!uidSet.has(cons.patientUid) || !uidSet.has(cons.doctorUid)) {
      warnings.push(`Consultation "${cons.id}" references an account UID no longer in active accounts.`);
    }
  }
  for (const msg of obj.messages!) {
    if (!consultationIds.has(msg.consultationId)) {
      errors.push(`Message "${msg.id}" references missing consultation "${msg.consultationId}".`);
    }
  }

  if (obj.revokedTokens !== undefined) {
    if (!Array.isArray(obj.revokedTokens)) {
      errors.push('Collection "revokedTokens" must be an array when present.');
    } else {
      collectDuplicateIds(obj.revokedTokens, 'jti', 'revokedTokens', errors);
      for (let i = 0; i < obj.revokedTokens.length; i++) {
        const entry = obj.revokedTokens[i] as Partial<PersistedRevokedTokenRecord> | null;
        if (!entry || typeof entry !== 'object') continue;
        if (typeof entry.exp !== 'number' || !Number.isFinite(entry.exp)) {
          errors.push(`revokedTokens[${i}] must have a numeric expiration timestamp.`);
        }
      }
    }
  }

  if (obj.passwordResetTokens !== undefined) {
    if (!Array.isArray(obj.passwordResetTokens)) {
      errors.push('Collection "passwordResetTokens" must be an array when present.');
    } else {
      collectDuplicateIds(obj.passwordResetTokens, 'id', 'passwordResetTokens', errors);
    }
  }

  if (obj.globalHealthCache !== null && obj.globalHealthCache !== undefined && typeof obj.globalHealthCache !== 'object') {
    errors.push('globalHealthCache must be null or an object.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    counts,
  };
}

function normalizeParsedDatabase(parsed: Partial<PersistentDatabaseShape>): PersistentDatabaseShape {
  const normalizedRevokedTokens: PersistedRevokedTokenRecord[] = Array.isArray(parsed.revokedTokens)
    ? parsed.revokedTokens
        .filter(
          (entry): entry is PersistedRevokedTokenRecord =>
            Boolean(entry) &&
            typeof entry === 'object' &&
            typeof entry.jti === 'string' &&
            entry.jti.trim().length > 0 &&
            typeof entry.exp === 'number' &&
            Number.isFinite(entry.exp),
        )
        .map((entry) => ({ jti: entry.jti.trim(), exp: entry.exp }))
    : [];

  const normalizedResetTokens: PersistedResetTokenRecord[] = Array.isArray(parsed.passwordResetTokens)
    ? parsed.passwordResetTokens
        .filter(
          (entry): entry is PersistedResetTokenRecord =>
            Boolean(entry) &&
            typeof entry === 'object' &&
            typeof entry.id === 'string' &&
            typeof entry.uid === 'string' &&
            typeof entry.email === 'string' &&
            typeof entry.codeHashHex === 'string' &&
            typeof entry.linkTokenHashHex === 'string' &&
            typeof entry.exp === 'number' &&
            Number.isFinite(entry.exp),
        )
        .map((entry) => ({
          id: entry.id,
          uid: entry.uid,
          email: entry.email,
          codeHashHex: entry.codeHashHex,
          linkTokenHashHex: entry.linkTokenHashHex,
          exp: entry.exp,
          attempts: typeof entry.attempts === 'number' && Number.isFinite(entry.attempts) ? entry.attempts : 0,
          verifiedAt: entry.verifiedAt,
          used: Boolean(entry.used),
          createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : new Date().toISOString(),
        }))
    : [];

  return {
    version: 2,
    adminSetupClaimed: Boolean(parsed.adminSetupClaimed),
    accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    healthHistory: Array.isArray(parsed.healthHistory) ? parsed.healthHistory : [],
    assessments: Array.isArray(parsed.assessments) ? parsed.assessments : [],
    preventivePlans: Array.isArray(parsed.preventivePlans) ? parsed.preventivePlans : [],
    savedMedicines: Array.isArray(parsed.savedMedicines) ? parsed.savedMedicines : [],
    savedExercises: Array.isArray(parsed.savedExercises) ? parsed.savedExercises : [],
    savedDietPlans: Array.isArray(parsed.savedDietPlans) ? parsed.savedDietPlans : [],
    consultations: Array.isArray(parsed.consultations) ? parsed.consultations : [],
    messages: Array.isArray(parsed.messages) ? parsed.messages : [],
    analyticsEvents: Array.isArray(parsed.analyticsEvents) ? parsed.analyticsEvents : [],
    revokedTokens: normalizedRevokedTokens,
    passwordResetTokens: normalizedResetTokens,
    globalHealthCache: parsed.globalHealthCache ?? null,
  };
}

function ensurePrivateDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  }
}

function writeAtomicSync(targetPath: string, content: string): void {
  const resolved = path.resolve(targetPath);
  const dir = path.dirname(resolved);
  ensurePrivateDir(dir);

  const baseName = path.basename(resolved);
  const tmpPath = path.join(dir, `.${baseName}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  let fd: number | null = null;
  try {
    fd = fs.openSync(tmpPath, 'wx', 0o600);
    fs.writeSync(fd, content, 0, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.chmodSync(tmpPath, 0o600);
    fs.renameSync(tmpPath, resolved);
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close failure on cleanup path
      }
    }
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // ignore temp cleanup error
    }
    throw new StorageError(
      'ATOMIC_WRITE_FAILED',
      `Failed atomic write to ${resolved}: ${err instanceof Error ? err.message : 'unknown error'}`,
    );
  }
}

function tryReadValidatedFile(filePath: string): PersistentDatabaseShape | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw) as Partial<PersistentDatabaseShape>;
    const normalized = normalizeParsedDatabase(parsed);
    const validation = validateStoreShape(normalized);
    if (!validation.valid) {
      console.error(
        `Storage integrity check rejected ${path.basename(filePath)}: ${validation.errors.join('; ')}`,
      );
      return null;
    }
    return normalized;
  } catch (err) {
    console.error(
      `Failed to parse store candidate ${path.basename(filePath)}:`,
      err instanceof Error ? err.message : 'unknown error',
    );
    return null;
  }
}

function getLastGoodPath(storePath: string): string {
  const resolved = path.resolve(storePath);
  return `${resolved}.lastgood.json`;
}

export function getDefaultBackupDir(storePath = DEFAULT_DB_PATH): string {
  return path.join(path.dirname(path.resolve(storePath)), 'backups');
}

function quarantineCorruptedFile(storePath: string): void {
  try {
    if (!fs.existsSync(storePath)) return;
    const resolved = path.resolve(storePath);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const quarantinePath = path.join(
      path.dirname(resolved),
      `${path.basename(resolved)}.corrupted.${stamp}.${crypto.randomBytes(3).toString('hex')}.json`,
    );
    fs.copyFileSync(resolved, quarantinePath);
    fs.chmodSync(quarantinePath, 0o600);
  } catch {
    // Non-fatal quarantine failure; never abort recovery
  }
}

export function loadStoreFromDisk(storePath = DEFAULT_DB_PATH): PersistentDatabaseShape {
  const resolved = path.resolve(storePath);
  if (!fs.existsSync(resolved)) {
    return createEmptyDatabase();
  }

  const primary = tryReadValidatedFile(resolved);
  if (primary) {
    return primary;
  }

  // Primary file existed but was corrupted or partial; preserve evidence and recover from last-known-good or latest valid backup.
  quarantineCorruptedFile(resolved);

  const lastGood = tryReadValidatedFile(getLastGoodPath(resolved));
  if (lastGood) {
    console.error(`Recovered store for ${path.basename(resolved)} from verified lastgood snapshot.`);
    return lastGood;
  }

  const backupDir = getDefaultBackupDir(resolved);
  if (fs.existsSync(backupDir)) {
    const candidates = fs
      .readdirSync(backupDir)
      .filter((name) => name.endsWith('.bak.json'))
      .sort()
      .reverse();
    for (const candidate of candidates) {
      const candidatePath = path.resolve(backupDir, candidate);
      if (!candidatePath.startsWith(backupDir + path.sep)) continue;
      const recovered = tryReadValidatedFile(candidatePath);
      if (recovered) {
        console.error(`Recovered store for ${path.basename(resolved)} from backup ${candidate}.`);
        return recovered;
      }
    }
  }

  throw new StorageError(
    'STORE_CORRUPTED_NO_RECOVERY',
    `Store file ${resolved} is corrupted or invalid and no verified backup could be loaded.`,
  );
}

export function saveStoreToDisk(data: PersistentDatabaseShape, storePath = DEFAULT_DB_PATH): void {
  const resolved = path.resolve(storePath);
  if (activeSyncWrites.has(resolved)) {
    throw new StorageError('CONCURRENT_SYNC_WRITE', `Re-entrant write detected for ${resolved}.`);
  }

  const normalized = normalizeParsedDatabase(data);
  const validation = validateStoreShape(normalized);
  if (!validation.valid) {
    throw new StorageValidationError(validation.errors);
  }

  activeSyncWrites.add(resolved);
  try {
    const serialized = JSON.stringify(normalized, null, 2);
    // Preserve last verified on-disk snapshot before replacing it atomically.
    if (fs.existsSync(resolved)) {
      const currentValid = tryReadValidatedFile(resolved);
      if (currentValid) {
        writeAtomicSync(getLastGoodPath(resolved), JSON.stringify(currentValid, null, 2));
      }
    }
    writeAtomicSync(resolved, serialized);
    if (postSaveHook) {
      postSaveHook(normalized, resolved);
    }
  } finally {
    activeSyncWrites.delete(resolved);
  }
}

/**
 * Serializes concurrent async read/modify/save cycles per store file path.
 */
export async function runWithStoreLock<T>(
  task: () => Promise<T> | T,
  storePath = DEFAULT_DB_PATH,
): Promise<T> {
  const key = path.resolve(storePath);
  const previous = writeLocksByPath.get(key) ?? Promise.resolve();
  let releaseCurrent: () => void = () => {};
  const nextGate = new Promise<void>((resolve) => {
    releaseCurrent = resolve;
  });
  const chained = previous.catch(() => undefined).then(() => nextGate);
  writeLocksByPath.set(key, chained);

  await previous.catch(() => undefined);
  try {
    return await task();
  } finally {
    releaseCurrent();
    if (writeLocksByPath.get(key) === chained) {
      writeLocksByPath.delete(key);
    }
  }
}

export function inspectStoreHealth(storePath = DEFAULT_DB_PATH): StoreHealthReport {
  const resolved = path.resolve(storePath);
  if (!fs.existsSync(resolved)) {
    return {
      storePath: resolved,
      exists: false,
      valid: true,
      version: 2,
      adminSetupClaimed: false,
      bytes: 0,
      sha256: null,
      counts: summarizeStoreCounts({}),
      errors: [],
      warnings: ['Store file does not exist yet on disk.'],
    };
  }

  try {
    const raw = fs.readFileSync(resolved, 'utf8');
    const stat = fs.statSync(resolved);
    const sha256 = crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
    const parsed = JSON.parse(raw) as Partial<PersistentDatabaseShape>;
    const normalized = normalizeParsedDatabase(parsed);
    const validation = validateStoreShape(normalized);
    return {
      storePath: resolved,
      exists: true,
      valid: validation.valid,
      version: typeof parsed.version === 'number' ? parsed.version : 0,
      adminSetupClaimed: Boolean(parsed.adminSetupClaimed),
      bytes: stat.size,
      sha256,
      counts: validation.counts,
      errors: validation.errors,
      warnings: validation.warnings,
    };
  } catch (err) {
    return {
      storePath: resolved,
      exists: true,
      valid: false,
      version: 0,
      adminSetupClaimed: false,
      bytes: 0,
      sha256: null,
      counts: summarizeStoreCounts({}),
      errors: [err instanceof Error ? err.message : 'Unable to parse store JSON.'],
      warnings: [],
    };
  }
}

export function createTimestampedBackup(
  storePath = DEFAULT_DB_PATH,
  backupDir?: string,
  tag = 'manual',
): StoreBackupResult {
  const resolvedStore = path.resolve(storePath);
  if (!fs.existsSync(resolvedStore)) {
    throw new StorageError('BACKUP_SOURCE_MISSING', `Cannot back up missing store file: ${resolvedStore}`);
  }

  const raw = fs.readFileSync(resolvedStore, 'utf8');
  let parsed: Partial<PersistentDatabaseShape>;
  try {
    parsed = JSON.parse(raw) as Partial<PersistentDatabaseShape>;
  } catch (err) {
    throw new StorageError(
      'BACKUP_SOURCE_CORRUPT',
      `Refusing to back up invalid JSON store: ${err instanceof Error ? err.message : 'parse error'}`,
    );
  }

  const normalized = normalizeParsedDatabase(parsed);
  const validation = validateStoreShape(normalized);
  if (!validation.valid) {
    throw new StorageValidationError(validation.errors);
  }

  const resolvedBackupDir = path.resolve(backupDir ?? getDefaultBackupDir(resolvedStore));
  ensurePrivateDir(resolvedBackupDir);

  const safeTag = tag.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'manual';
  const createdAt = new Date().toISOString();
  const stamp = createdAt.replace(/[:.]/g, '-');
  const suffix = crypto.randomBytes(3).toString('hex');
  const fileName = `medivision-store.${stamp}.${safeTag}.${suffix}.bak.json`;
  const backupPath = path.resolve(resolvedBackupDir, fileName);

  if (!backupPath.startsWith(resolvedBackupDir + path.sep)) {
    throw new StorageError('INVALID_BACKUP_PATH', 'Backup destination must stay inside backup directory.');
  }

  // Exclusive creation flag 'wx' prevents accidental overwrite of any existing backup file.
  let fd: number | null = null;
  try {
    fd = fs.openSync(backupPath, 'wx', 0o600);
    fs.writeSync(fd, raw, 0, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.chmodSync(backupPath, 0o600);
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
    throw new StorageError(
      'BACKUP_WRITE_FAILED',
      `Unable to write backup file: ${err instanceof Error ? err.message : 'unknown error'}`,
    );
  }

  const sha256 = crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
  const stat = fs.statSync(backupPath);
  return {
    backupPath,
    sha256,
    bytes: stat.size,
    createdAt,
    counts: validation.counts,
  };
}

export function restoreStoreFromBackup(
  backupFilePath: string,
  targetStorePath = DEFAULT_DB_PATH,
  allowedBackupDir?: string,
): StoreRestoreResult {
  const resolvedBackup = path.resolve(backupFilePath);
  if (allowedBackupDir) {
    const resolvedBase = path.resolve(allowedBackupDir);
    if (!resolvedBackup.startsWith(resolvedBase + path.sep)) {
      throw new StorageError('INVALID_BACKUP_PATH', 'Restore source path escapes configured backup directory.');
    }
  }
  if (!fs.existsSync(resolvedBackup)) {
    throw new StorageError('BACKUP_NOT_FOUND', `Backup file not found: ${resolvedBackup}`);
  }

  const raw = fs.readFileSync(resolvedBackup, 'utf8');
  let parsed: Partial<PersistentDatabaseShape>;
  try {
    parsed = JSON.parse(raw) as Partial<PersistentDatabaseShape>;
  } catch (err) {
    throw new StorageError(
      'BACKUP_CORRUPTED',
      `Backup file contains invalid JSON: ${err instanceof Error ? err.message : 'parse error'}`,
    );
  }

  const normalized = normalizeParsedDatabase(parsed);
  const validation = validateStoreShape(normalized);
  if (!validation.valid) {
    throw new StorageValidationError(validation.errors);
  }

  const resolvedTarget = path.resolve(targetStorePath);
  let preRestoreBackupPath: string | undefined;
  if (fs.existsSync(resolvedTarget)) {
    const currentHealth = inspectStoreHealth(resolvedTarget);
    if (currentHealth.valid) {
      const preBackup = createTimestampedBackup(
        resolvedTarget,
        allowedBackupDir ?? getDefaultBackupDir(resolvedTarget),
        'pre-restore',
      );
      preRestoreBackupPath = preBackup.backupPath;
    }
  }

  saveStoreToDisk(normalized, resolvedTarget);
  const restoredRaw = fs.readFileSync(resolvedTarget, 'utf8');
  const sha256 = crypto.createHash('sha256').update(restoredRaw, 'utf8').digest('hex');

  return {
    restoredPath: resolvedTarget,
    backupSourcePath: resolvedBackup,
    preRestoreBackupPath,
    sha256,
    counts: validation.counts,
  };
}

export function getStorePath(): string {
  return DEFAULT_DB_PATH;
}
