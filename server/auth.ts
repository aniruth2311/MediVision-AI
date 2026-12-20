import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import {
  DEFAULT_ROLE_PERMISSIONS,
  normalizeLegacyRole,
  type AccountStatus,
  type PatientProfileDetails,
  type PermissionKey,
  type ProfessionalDetails,
  type UserRole,
} from '../src/lib/authTypes.js';
import {
  loadStoreFromDisk,
  saveStoreToDisk,
  type ConsultationMessageRecord,
  type ConsultationRecord,
  type ConsultationStatus,
  type GlobalHealthCacheShape,
  type PersistedAccountRecord,
  type PersistedAssessmentRecord,
  type PersistedAuditLog,
  type PersistedHealthHistoryItem,
  type PersistedResetTokenRecord,
  type PersistentDatabaseShape,
  type SavedDietPlanRecord,
  type SavedExerciseRecord,
  type SavedMedicineRecord,
  type SavedPreventivePlanRecord,
  type SharedDataScope,
} from './store.js';
import {
  getEmailDeliveryStatus,
  resolvePublicAppUrl,
  sendPasswordResetEmail,
  type EmailProvider,
} from './mailer.js';
import {
  aggregateAnalyticsEvents,
  classifyDeviceCategory,
  normalizeModuleFromPath,
  type AnalyticsEventRecord,
  type AnalyticsEventType,
  type AnalyticsFilterOptions,
} from '../src/lib/analyticsLogic.js';
import type { GeneratedPreventivePlan, PreventivePlanInput } from '../src/lib/preventivePlanner.js';

export type ServerUserRole = UserRole;

export interface StoredAccountRecord {
  uid: string;
  username?: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
  permissions: PermissionKey[];
  passwordSalt: string;
  passwordHash: Buffer;
  patientProfile?: PatientProfileDetails;
  professionalDetails?: ProfessionalDetails;
  sessionVersion?: number;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface SafeUserDTO {
  uid: string;
  username?: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
  permissions: PermissionKey[];
  patientProfile?: PatientProfileDetails;
  professionalDetails?: ProfessionalDetails;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface AuditLogEntry extends PersistedAuditLog {}

export interface HealthHistoryItem extends PersistedHealthHistoryItem {
  timestamp: string;
}

export interface VerifiedSessionPayload {
  jti: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  exp: number;
  sv?: number;
}

export interface ApprovedProfessionalDTO {
  uid: string;
  displayName: string;
  specialty: string;
  institution: string;
  yearsExperience?: number;
}

export interface ConsultationGovernanceDTO {
  id: string;
  patientUid: string;
  doctorUid: string;
  doctorSpecialty: string;
  status: ConsultationStatus;
  consentGranted: boolean;
  sharedScopes: SharedDataScope[];
  messageCount: number;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
}

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours
const RESET_TTL_MS = 1000 * 60 * 15; // 15 minutes
const RESET_RATE_WINDOW_MS = 1000 * 60 * 15;
const MAX_RESET_REQUESTS_PER_IP = 8;
const MAX_RESET_REQUESTS_PER_EMAIL = 4;
const MAX_RESET_VERIFY_ATTEMPTS = 5;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;
const RESET_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const accountsByUid = new Map<string, StoredAccountRecord>();
const uidByEmail = new Map<string, string>();
const uidByUsername = new Map<string, string>();
const revokedTokensByJti = new Map<string, number>();
const resetRequestRateMap = new Map<string, number[]>();
const resetVerifyRateMap = new Map<string, number[]>();

let auditLogs: PersistedAuditLog[] = [];
let healthHistory: PersistedHealthHistoryItem[] = [];
let assessments: PersistedAssessmentRecord[] = [];
let preventivePlans: SavedPreventivePlanRecord[] = [];
let savedMedicines: SavedMedicineRecord[] = [];
let savedExercises: SavedExerciseRecord[] = [];
let savedDietPlans: SavedDietPlanRecord[] = [];
let consultations: ConsultationRecord[] = [];
let messages: ConsultationMessageRecord[] = [];
let analyticsEvents: AnalyticsEventRecord[] = [];
let passwordResetTokens: PersistedResetTokenRecord[] = [];
let globalHealthCache: GlobalHealthCacheShape | null = null;

let adminSetupClaimed = false;
let adminSetupInFlight = false;
let persistenceEnabled = process.env.MEDIVISION_DISABLE_DISK_PERSIST !== '1';

function pruneExpiredRevokedTokens(now = Date.now()): void {
  for (const [jti, exp] of revokedTokensByJti.entries()) {
    if (!Number.isFinite(exp) || exp < now) {
      revokedTokensByJti.delete(jti);
    }
  }
}

function pruneExpiredResetTokens(now = Date.now()): void {
  passwordResetTokens = passwordResetTokens.filter(
    (entry) => !entry.used && Number.isFinite(entry.exp) && entry.exp > now,
  );
}

export function reloadStoreFromData(loaded: PersistentDatabaseShape): void {
  accountsByUid.clear();
  uidByEmail.clear();
  uidByUsername.clear();
  revokedTokensByJti.clear();

  adminSetupClaimed = loaded.adminSetupClaimed;
  for (const acc of loaded.accounts) {
    const role = normalizeLegacyRole(acc.role);
    const hasStoredPermissions = Array.isArray(acc.permissions);
    const rawPerms = (hasStoredPermissions ? acc.permissions : DEFAULT_ROLE_PERMISSIONS[role]) as string[];

    // Migrate legacy imaging_access -> preventive_access while preserving explicit admin revocations
    const migrated = new Set<PermissionKey>();
    let migratedFromLegacyImaging = false;
    for (const p of rawPerms) {
      if (p === 'imaging_access') {
        migrated.add('preventive_access');
        migratedFromLegacyImaging = true;
      } else if (p === 'medicine_access') {
        continue;
      } else if (role === 'USER' && (p === 'analytics_access' || p === 'dataset_access')) {
        continue;
      } else if (role === 'HEALTHCARE_PROFESSIONAL' && p === 'dataset_access') {
        continue;
      } else {
        migrated.add(p as PermissionKey);
      }
    }
    if (!hasStoredPermissions || migratedFromLegacyImaging) {
      if (!migrated.has('preventive_access')) migrated.add('preventive_access');
      if (role !== 'ADMIN' && !migrated.has('consultations_access')) migrated.add('consultations_access');
    }
    const cleanedPermissions = Array.from(migrated);

    const hydrated: StoredAccountRecord = {
      uid: acc.uid,
      username: acc.username,
      email: acc.email,
      displayName: acc.displayName,
      role,
      status: acc.status,
      permissions: cleanedPermissions,
      passwordSalt: acc.passwordSalt,
      passwordHash: Buffer.from(acc.passwordHashHex, 'hex'),
      patientProfile: acc.patientProfile,
      professionalDetails: acc.professionalDetails,
      sessionVersion: typeof acc.sessionVersion === 'number' && acc.sessionVersion >= 1 ? acc.sessionVersion : 1,
      createdAt: acc.createdAt,
      updatedAt: acc.updatedAt,
      lastLoginAt: acc.lastLoginAt,
    };
    accountsByUid.set(hydrated.uid, hydrated);
    uidByEmail.set(hydrated.email.toLowerCase(), hydrated.uid);
    if (hydrated.username) {
      uidByUsername.set(hydrated.username.toLowerCase(), hydrated.uid);
    }
    if (hydrated.role === 'ADMIN') {
      adminSetupClaimed = true;
    }
  }

  const now = Date.now();
  if (Array.isArray(loaded.revokedTokens)) {
    for (const entry of loaded.revokedTokens) {
      if (entry && typeof entry.jti === 'string' && typeof entry.exp === 'number' && entry.exp >= now) {
        revokedTokensByJti.set(entry.jti, entry.exp);
      }
    }
  }

  passwordResetTokens = Array.isArray(loaded.passwordResetTokens)
    ? loaded.passwordResetTokens.filter((entry) => !entry.used && entry.exp > now)
    : [];

  auditLogs = loaded.auditLogs;
  healthHistory = loaded.healthHistory;
  assessments = loaded.assessments;
  preventivePlans = loaded.preventivePlans;
  savedMedicines = loaded.savedMedicines;
  savedExercises = loaded.savedExercises;
  savedDietPlans = loaded.savedDietPlans;
  consultations = loaded.consultations;
  messages = loaded.messages;
  analyticsEvents = loaded.analyticsEvents;
  globalHealthCache = loaded.globalHealthCache;
}

function hydrateFromDisk(): void {
  if (!persistenceEnabled) return;
  const loaded = loadStoreFromDisk();
  reloadStoreFromData(loaded);
}

export function exportStoreSnapshot(): PersistentDatabaseShape {
  pruneExpiredRevokedTokens();
  pruneExpiredResetTokens();
  const serializedAccounts: PersistedAccountRecord[] = Array.from(accountsByUid.values()).map((acc) => ({
    uid: acc.uid,
    username: acc.username,
    email: acc.email,
    displayName: acc.displayName,
    role: acc.role,
    status: acc.status,
    permissions: [...acc.permissions],
    passwordSalt: acc.passwordSalt,
    passwordHashHex: acc.passwordHash.toString('hex'),
    patientProfile: acc.patientProfile,
    professionalDetails: acc.professionalDetails,
    ...(acc.sessionVersion && acc.sessionVersion > 1 ? { sessionVersion: acc.sessionVersion } : {}),
    createdAt: acc.createdAt,
    updatedAt: acc.updatedAt,
    lastLoginAt: acc.lastLoginAt,
  }));

  return {
    version: 2,
    adminSetupClaimed,
    accounts: serializedAccounts,
    auditLogs: auditLogs.slice(0, 1000),
    healthHistory: healthHistory.slice(0, 2000),
    assessments: assessments.slice(0, 1000),
    preventivePlans: preventivePlans.slice(0, 500),
    savedMedicines: savedMedicines.slice(0, 500),
    savedExercises: savedExercises.slice(0, 500),
    savedDietPlans: savedDietPlans.slice(0, 500),
    consultations: consultations.slice(0, 500),
    messages: messages.slice(0, 5000),
    analyticsEvents: analyticsEvents.slice(0, 10000),
    revokedTokens: Array.from(revokedTokensByJti.entries())
      .slice(-5000)
      .map(([jti, exp]) => ({ jti, exp })),
    passwordResetTokens: passwordResetTokens.slice(0, 500),
    globalHealthCache,
  };
}

function persist(): void {
  if (!persistenceEnabled) return;
  saveStoreToDisk(exportStoreSnapshot());
}

hydrateFromDisk();

function hashPassword(password: string, saltHex: string): Buffer {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64);
}

function createPasswordHash(password: string): { salt: string; hash: Buffer } {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: hashPassword(password, salt) };
}

function verifyPassword(password: string, salt: string, expectedHash: Buffer): boolean {
  const candidate = hashPassword(password, salt);
  if (candidate.length !== expectedHash.length) return false;
  return crypto.timingSafeEqual(candidate, expectedHash);
}

function makeUid(prefix = 'usr'): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

export function toSafeUser(record: StoredAccountRecord): SafeUserDTO {
  return {
    uid: record.uid,
    username: record.username,
    email: record.email,
    displayName: record.displayName,
    role: record.role,
    status: record.status,
    permissions:
      record.role === 'USER'
        ? record.permissions.filter((p) => p !== 'analytics_access' && p !== 'dataset_access')
        : record.role === 'HEALTHCARE_PROFESSIONAL'
          ? record.permissions.filter((p) => p !== 'dataset_access')
          : [...record.permissions],
    patientProfile: record.patientProfile ? { ...record.patientProfile } : undefined,
    professionalDetails: record.professionalDetails ? { ...record.professionalDetails } : undefined,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    lastLoginAt: record.lastLoginAt,
  };
}

export function appendAuditLog(entry: {
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  module: string;
  targetUid?: string;
  details: string;
}): AuditLogEntry {
  const record: AuditLogEntry = {
    id: `log-${crypto.randomBytes(5).toString('hex')}`,
    timestamp: new Date().toISOString(),
    actorUid: entry.actorUid,
    actorEmail: entry.actorEmail,
    actorRole: entry.actorRole,
    action: entry.action,
    module: entry.module,
    targetUid: entry.targetUid,
    details: entry.details.slice(0, 400),
  };
  auditLogs.unshift(record);
  if (auditLogs.length > 1000) auditLogs.length = 1000;
  persist();
  return record;
}

export function appendHealthHistory(entry: {
  ownerId: string;
  category: PersistedHealthHistoryItem['category'];
  title: string;
  summary: string;
}): HealthHistoryItem {
  const createdAt = new Date().toISOString();
  const item: PersistedHealthHistoryItem = {
    id: `hh-${crypto.randomBytes(5).toString('hex')}`,
    ownerId: entry.ownerId,
    category: entry.category,
    title: entry.title.slice(0, 120),
    summary: entry.summary.slice(0, 400),
    createdAt,
  };
  healthHistory.unshift(item);
  if (healthHistory.length > 2000) healthHistory.length = 2000;
  persist();
  return { ...item, timestamp: createdAt };
}

export function getConfiguredBootstrapPassword(): string | undefined {
  const raw = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
  return raw && raw.length > 0 ? raw : undefined;
}

export function isBootstrapPasswordRequired(configured?: string): boolean {
  return typeof configured === 'string' && configured.trim().length > 0;
}

export function verifyBootstrapPassword(
  candidate: string | undefined,
  configured: string | undefined,
): boolean {
  const expected = configured?.trim();
  if (!expected) return true;
  if (typeof candidate !== 'string' || candidate.trim().length === 0) return false;
  const candidateDigest = crypto.createHash('sha256').update(candidate).digest();
  const expectedDigest = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(candidateDigest, expectedDigest);
}

export function isValidEmailAddress(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return trimmed.length >= 5 && trimmed.length <= 160 && EMAIL_PATTERN.test(trimmed);
}

export function validateUsername(raw: string): { ok: boolean; normalized: string; error?: string } {
  if (typeof raw !== 'string') {
    return { ok: false, normalized: '', error: 'Administrator username is required.' };
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 32) {
    return { ok: false, normalized, error: 'Administrator username must be between 3 and 32 characters.' };
  }
  if (!USERNAME_PATTERN.test(normalized)) {
    return {
      ok: false,
      normalized,
      error: 'Administrator username may only contain letters, numbers, dots, underscores, and hyphens.',
    };
  }
  return { ok: true, normalized };
}

export interface InitialAdminSetupInput {
  displayName: string;
  email: string;
  username: string;
  password: string;
  confirmPassword: string;
  bootstrapPassword?: string;
}

export function validateInitialAdminInput(
  params: InitialAdminSetupInput,
  configuredBootstrapPassword?: string,
): {
  ok: boolean;
  status?: 400 | 403;
  error?: string;
  normalized?: { displayName: string; email: string; username: string; password: string };
} {
  const displayName = typeof params.displayName === 'string' ? params.displayName.trim() : '';
  if (displayName.length < 2 || displayName.length > 80) {
    return { ok: false, status: 400, error: 'Please provide your full name (2–80 characters).' };
  }
  if (!isValidEmailAddress(params.email)) {
    return { ok: false, status: 400, error: 'Please enter a valid administrator email address.' };
  }
  const usernameCheck = validateUsername(params.username);
  if (!usernameCheck.ok) {
    return { ok: false, status: 400, error: usernameCheck.error };
  }
  if (typeof params.password !== 'string' || params.password.length < 8 || params.password.length > 128) {
    return { ok: false, status: 400, error: 'Password must be between 8 and 128 characters long.' };
  }
  if (params.password !== params.confirmPassword) {
    return { ok: false, status: 400, error: 'Password and confirm password do not match.' };
  }
  if (isBootstrapPasswordRequired(configuredBootstrapPassword)) {
    if (!verifyBootstrapPassword(params.bootstrapPassword, configuredBootstrapPassword)) {
      return {
        ok: false,
        status: 403,
        error: 'Invalid or missing administrator bootstrap authorization password.',
      };
    }
  }
  return {
    ok: true,
    normalized: {
      displayName,
      email: params.email.trim().toLowerCase(),
      username: usernameCheck.normalized,
      password: params.password,
    },
  };
}

export function hasAnyAdminRecord(): boolean {
  if (adminSetupClaimed) return true;
  for (const acc of accountsByUid.values()) {
    if (acc.role === 'ADMIN') return true;
  }
  return false;
}

export function hasAnyAdminAccount(): boolean {
  for (const acc of accountsByUid.values()) {
    if (acc.role === 'ADMIN' && acc.status === 'active') return true;
  }
  return false;
}

export function getAuthStatus(): {
  requiresAdminSetup: boolean;
  bootstrapPasswordRequired: boolean;
  totalAccounts: number;
  roles: UserRole[];
  emailDeliveryConfigured: boolean;
  emailProvider: EmailProvider;
} {
  const emailStatus = getEmailDeliveryStatus();
  return {
    requiresAdminSetup: !hasAnyAdminRecord(),
    bootstrapPasswordRequired: isBootstrapPasswordRequired(getConfiguredBootstrapPassword()),
    totalAccounts: accountsByUid.size,
    roles: ['ADMIN', 'HEALTHCARE_PROFESSIONAL', 'USER'],
    emailDeliveryConfigured: emailStatus.configured,
    emailProvider: emailStatus.provider,
  };
}

export function setupInitialAdminAccount(
  params: InitialAdminSetupInput,
  options?: { configuredBootstrapPassword?: string },
): {
  ok: boolean;
  status?: 400 | 403 | 409;
  error?: string;
  user?: SafeUserDTO;
  account?: StoredAccountRecord;
} {
  if (adminSetupInFlight || hasAnyAdminRecord()) {
    appendAuditLog({
      actorUid: 'anonymous',
      actorEmail: typeof params.email === 'string' ? params.email.trim().toLowerCase().slice(0, 160) : 'unknown',
      actorRole: 'UNKNOWN',
      action: 'ADMIN_INITIAL_SETUP_BLOCKED',
      module: 'Security',
      details: 'Blocked duplicate attempt to run initial administrator setup.',
    });
    return {
      ok: false,
      status: 409,
      error: 'An administrator account has already been initialized. Please sign in.',
    };
  }

  adminSetupInFlight = true;
  try {
    const configuredBootstrapPassword =
      options && 'configuredBootstrapPassword' in options
        ? options.configuredBootstrapPassword
        : getConfiguredBootstrapPassword();
    const validation = validateInitialAdminInput(params, configuredBootstrapPassword);
    if (!validation.ok || !validation.normalized) {
      if (validation.status === 403) {
        appendAuditLog({
          actorUid: 'anonymous',
          actorEmail: typeof params.email === 'string' ? params.email.trim().toLowerCase().slice(0, 160) : 'unknown',
          actorRole: 'UNKNOWN',
          action: 'ADMIN_INITIAL_SETUP_DENIED',
          module: 'Security',
          details: 'Initial administrator setup rejected: invalid or missing bootstrap authorization password.',
        });
      }
      return { ok: false, status: validation.status ?? 400, error: validation.error };
    }

    const { displayName, email, username, password } = validation.normalized;
    if (uidByEmail.has(email)) {
      return { ok: false, status: 409, error: 'That email address is already registered.' };
    }
    if (uidByUsername.has(username)) {
      return { ok: false, status: 409, error: 'That administrator username is already taken.' };
    }

    if (hasAnyAdminRecord()) {
      return {
        ok: false,
        status: 409,
        error: 'An administrator account has already been initialized. Please sign in.',
      };
    }

    const now = new Date().toISOString();
    const { salt, hash } = createPasswordHash(password);
    const uid = makeUid('adm');
    const record: StoredAccountRecord = {
      uid,
      username,
      email,
      displayName,
      role: 'ADMIN',
      status: 'active',
      permissions: [...DEFAULT_ROLE_PERMISSIONS.ADMIN],
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: now,
      updatedAt: now,
    };

    accountsByUid.set(uid, record);
    uidByEmail.set(email, uid);
    uidByUsername.set(username, uid);
    adminSetupClaimed = true;

    appendAuditLog({
      actorUid: uid,
      actorEmail: email,
      actorRole: 'ADMIN',
      action: 'ADMIN_INITIAL_SETUP',
      module: 'Authentication',
      targetUid: uid,
      details: `Initial administrator account (@${username}) created via one-time setup.`,
    });

    return { ok: true, account: record, user: toSafeUser(record) };
  } finally {
    adminSetupInFlight = false;
  }
}

export function registerAccount(params: {
  email: string;
  password: string;
  displayName: string;
  requestedRole: 'USER' | 'HEALTHCARE_PROFESSIONAL';
  patientProfile?: PatientProfileDetails;
  professionalDetails?: ProfessionalDetails;
}): { ok: boolean; error?: string; user?: SafeUserDTO; message?: string } {
  const email = params.email.trim().toLowerCase();
  if (uidByEmail.has(email)) {
    return { ok: false, error: 'An account with this email address already exists.' };
  }

  const role: UserRole =
    params.requestedRole === 'HEALTHCARE_PROFESSIONAL' ? 'HEALTHCARE_PROFESSIONAL' : 'USER';
  const status: AccountStatus = role === 'HEALTHCARE_PROFESSIONAL' ? 'pending_approval' : 'active';
  const now = new Date().toISOString();
  const { salt, hash } = createPasswordHash(params.password);
  const uid = makeUid(role === 'HEALTHCARE_PROFESSIONAL' ? 'pro' : 'pat');

  const record: StoredAccountRecord = {
    uid,
    email,
    displayName: params.displayName.trim().slice(0, 80),
    role,
    status,
    permissions: [...DEFAULT_ROLE_PERMISSIONS[role]],
    passwordSalt: salt,
    passwordHash: hash,
    patientProfile: role === 'USER' ? params.patientProfile : undefined,
    professionalDetails: role === 'HEALTHCARE_PROFESSIONAL' ? params.professionalDetails : undefined,
    createdAt: now,
    updatedAt: now,
  };

  accountsByUid.set(uid, record);
  uidByEmail.set(email, uid);

  appendAuditLog({
    actorUid: uid,
    actorEmail: email,
    actorRole: role,
    action: role === 'HEALTHCARE_PROFESSIONAL' ? 'PROFESSIONAL_REGISTRATION_PENDING' : 'PATIENT_REGISTERED',
    module: 'Authentication',
    targetUid: uid,
    details:
      role === 'HEALTHCARE_PROFESSIONAL'
        ? `Healthcare professional application submitted (${params.professionalDetails?.specialty || 'General'}). Awaiting administrator approval.`
        : 'New patient account registered and activated.',
  });

  return {
    ok: true,
    user: toSafeUser(record),
    message:
      role === 'HEALTHCARE_PROFESSIONAL'
        ? 'Your healthcare professional application has been submitted and is pending administrator approval before sign-in.'
        : 'Your account has been created successfully. You are ready to sign in.',
  };
}

export function authenticateUser(params: {
  email: string;
  password: string;
  expectedRole?: UserRole;
}): { ok: boolean; error?: string; account?: StoredAccountRecord } {
  const email = params.email.trim().toLowerCase();
  const uid = uidByEmail.get(email);
  if (!uid) {
    appendAuditLog({
      actorUid: 'anonymous',
      actorEmail: email,
      actorRole: 'UNKNOWN',
      action: 'LOGIN_FAILED',
      module: 'Authentication',
      details: 'Failed sign-in attempt: unrecognized email address.',
    });
    return { ok: false, error: 'Invalid email address or password.' };
  }
  const account = accountsByUid.get(uid);
  if (!account || !verifyPassword(params.password, account.passwordSalt, account.passwordHash)) {
    appendAuditLog({
      actorUid: uid,
      actorEmail: email,
      actorRole: account?.role ?? 'UNKNOWN',
      action: 'LOGIN_FAILED',
      module: 'Authentication',
      targetUid: uid,
      details: 'Failed sign-in attempt: incorrect password.',
    });
    return { ok: false, error: 'Invalid email address or password.' };
  }

  account.role = normalizeLegacyRole(account.role);

  if (account.status === 'suspended') {
    return { ok: false, error: 'This account has been suspended. Please contact the platform administrator.' };
  }
  if (account.status === 'pending_approval') {
    return { ok: false, error: 'Your healthcare professional application is awaiting administrator approval.' };
  }
  if (account.status === 'rejected') {
    const reason = account.professionalDetails?.rejectionReason;
    return {
      ok: false,
      error: reason
        ? `Your professional application was declined: ${reason}`
        : 'Your healthcare professional application was not approved.',
    };
  }
  if (params.expectedRole && account.role !== params.expectedRole) {
    return {
      ok: false,
      error: 'This account does not belong to the selected portal. Please sign in through the matching portal.',
    };
  }

  account.lastLoginAt = new Date().toISOString();
  account.updatedAt = account.lastLoginAt;

  appendAuditLog({
    actorUid: account.uid,
    actorEmail: account.email,
    actorRole: account.role,
    action: 'LOGIN_SUCCESS',
    module: 'Authentication',
    targetUid: account.uid,
    details: `Signed in via ${account.role} portal.`,
  });

  return { ok: true, account };
}

export function signSessionToken(account: StoredAccountRecord): string {
  const payload: VerifiedSessionPayload = {
    jti: crypto.randomBytes(12).toString('hex'),
    uid: account.uid,
    email: account.email,
    displayName: account.displayName,
    role: account.role,
    exp: Date.now() + TOKEN_TTL_MS,
    sv: account.sessionVersion ?? 1,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): VerifiedSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as VerifiedSessionPayload;
    if (!decoded || typeof decoded.jti !== 'string' || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    if (revokedTokensByJti.has(decoded.jti)) return null;
    const account = accountsByUid.get(decoded.uid);
    if (!account || account.status !== 'active') return null;
    if ((decoded.sv ?? 1) !== (account.sessionVersion ?? 1)) return null;
    return {
      ...decoded,
      role: account.role,
      displayName: account.displayName,
      email: account.email,
      sv: account.sessionVersion ?? 1,
    };
  } catch {
    return null;
  }
}

export function extractSessionFromReq(req: Request): VerifiedSessionPayload | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return verifySessionToken(header.slice(7).trim());
}

export function revokeSessionToken(req: Request): boolean {
  const session = extractSessionFromReq(req);
  if (!session) return false;
  pruneExpiredRevokedTokens();
  revokedTokensByJti.set(session.jti, session.exp);
  appendAuditLog({
    actorUid: session.uid,
    actorEmail: session.email,
    actorRole: session.role,
    action: 'LOGOUT',
    module: 'Authentication',
    targetUid: session.uid,
    details: 'User signed out and session token revoked.',
  });
  return true;
}

function consumeRateLimit(
  bucketMap: Map<string, number[]>,
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): boolean {
  const entries = (bucketMap.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (entries.length >= limit) {
    bucketMap.set(key, entries);
    return false;
  }
  entries.push(now);
  bucketMap.set(key, entries);
  return true;
}

function generateVerificationCode(): string {
  const chars: string[] = [];
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) {
    chars.push(RESET_CODE_ALPHABET[bytes[i] % RESET_CODE_ALPHABET.length]);
  }
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

function normalizeResetCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length || aHex.length === 0) return false;
  return crypto.timingSafeEqual(Buffer.from(aHex, 'hex'), Buffer.from(bHex, 'hex'));
}

const GENERIC_RESET_SENT_MESSAGE =
  'If an eligible User or Healthcare Professional account matches that email address, a verification code and reset link have been sent. Check your inbox and spam folder.';

export async function requestPasswordReset(
  emailRaw: string,
  clientIp = 'unknown',
): Promise<{
  ok: boolean;
  status: 200 | 400 | 429 | 502 | 503;
  emailDeliveryConfigured: boolean;
  message?: string;
  error?: string;
  expiresInMinutes?: number;
}> {
  if (!isValidEmailAddress(emailRaw)) {
    return {
      ok: false,
      status: 400,
      emailDeliveryConfigured: getEmailDeliveryStatus().configured,
      error: 'Please enter a valid email address.',
    };
  }

  const email = emailRaw.trim().toLowerCase();
  const ipAllowed = consumeRateLimit(resetRequestRateMap, `ip:${clientIp}`, MAX_RESET_REQUESTS_PER_IP, RESET_RATE_WINDOW_MS);
  const emailAllowed = consumeRateLimit(resetRequestRateMap, `em:${email}`, MAX_RESET_REQUESTS_PER_EMAIL, RESET_RATE_WINDOW_MS);
  if (!ipAllowed || !emailAllowed) {
    return {
      ok: false,
      status: 429,
      emailDeliveryConfigured: getEmailDeliveryStatus().configured,
      error: 'Too many password recovery requests. Please wait a few minutes and try again.',
    };
  }

  const emailStatus = getEmailDeliveryStatus();
  if (!emailStatus.configured) {
    appendAuditLog({
      actorUid: 'anonymous',
      actorEmail: email,
      actorRole: 'UNKNOWN',
      action: 'PASSWORD_RESET_UNAVAILABLE',
      module: 'Authentication',
      details: 'Self-service email password reset attempted while outbound email delivery is unconfigured.',
    });
    return {
      ok: false,
      status: 503,
      emailDeliveryConfigured: false,
      error:
        'Password recovery email is not configured on this server. Configure SMTP or RESEND_API_KEY in server settings to enable self-service email verification.',
    };
  }

  pruneExpiredResetTokens();

  const uid = uidByEmail.get(email);
  const account = uid ? accountsByUid.get(uid) : undefined;

  // Anti-enumeration + strict ADMIN protection: only active USER / HEALTHCARE_PROFESSIONAL accounts receive tokens.
  if (
    !account ||
    account.status !== 'active' ||
    (account.role !== 'USER' && account.role !== 'HEALTHCARE_PROFESSIONAL')
  ) {
    return {
      ok: true,
      status: 200,
      emailDeliveryConfigured: true,
      expiresInMinutes: Math.round(RESET_TTL_MS / 60000),
      message: GENERIC_RESET_SENT_MESSAGE,
    };
  }

  const formattedCode = generateVerificationCode();
  const normalizedCode = normalizeResetCode(formattedCode);
  const linkToken = crypto.randomBytes(32).toString('base64url');
  const expiresAt = Date.now() + RESET_TTL_MS;
  const expiresInMinutes = Math.round(RESET_TTL_MS / 60000);

  const tokenRecord: PersistedResetTokenRecord = {
    id: `rst-${crypto.randomBytes(6).toString('hex')}`,
    uid: account.uid,
    email: account.email,
    codeHashHex: sha256Hex(normalizedCode),
    linkTokenHashHex: sha256Hex(linkToken),
    exp: expiresAt,
    attempts: 0,
    used: false,
    createdAt: new Date().toISOString(),
  };

  // Single active token per account at any time
  passwordResetTokens = passwordResetTokens.filter((t) => t.uid !== account.uid);
  passwordResetTokens.unshift(tokenRecord);
  persist();

  const portalSlug = account.role === 'HEALTHCARE_PROFESSIONAL' ? 'professional' : 'user';
  const resetUrl = `${resolvePublicAppUrl()}/login/${portalSlug}?mode=reset&token=${encodeURIComponent(linkToken)}&email=${encodeURIComponent(account.email)}`;

  const sendResult = await sendPasswordResetEmail({
    toEmail: account.email,
    displayName: account.displayName,
    code: formattedCode,
    resetUrl,
    expiresInMinutes,
  });

  if (!sendResult.ok) {
    passwordResetTokens = passwordResetTokens.filter((t) => t.id !== tokenRecord.id);
    persist();
    appendAuditLog({
      actorUid: account.uid,
      actorEmail: account.email,
      actorRole: account.role,
      action: 'PASSWORD_RESET_EMAIL_FAILED',
      module: 'Authentication',
      targetUid: account.uid,
      details: `Outbound email delivery failed (${sendResult.provider}). Recovery token discarded.`,
    });
    return {
      ok: false,
      status: 502,
      emailDeliveryConfigured: true,
      error: 'Unable to deliver verification email right now. Please try again shortly.',
    };
  }

  appendAuditLog({
    actorUid: account.uid,
    actorEmail: account.email,
    actorRole: account.role,
    action: 'PASSWORD_RESET_EMAIL_SENT',
    module: 'Authentication',
    targetUid: account.uid,
    details: `Sent single-use password reset verification email via ${sendResult.provider} (secret omitted).`,
  });

  return {
    ok: true,
    status: 200,
    emailDeliveryConfigured: true,
    expiresInMinutes,
    message: GENERIC_RESET_SENT_MESSAGE,
  };
}

function findMatchingResetEntry(params: {
  email?: string;
  code?: string;
  token?: string;
}): {
  matched: PersistedResetTokenRecord | null;
  lockedOrInvalidReason?: string;
} {
  pruneExpiredResetTokens();

  const rawToken = typeof params.token === 'string' ? params.token.trim() : '';
  if (rawToken.length >= 20) {
    const tokenDigest = sha256Hex(rawToken);
    for (const entry of passwordResetTokens) {
      if (timingSafeHexEqual(tokenDigest, entry.linkTokenHashHex)) {
        if (entry.attempts >= MAX_RESET_VERIFY_ATTEMPTS) {
          return { matched: null, lockedOrInvalidReason: 'Verification attempts exceeded. Request a new recovery email.' };
        }
        return { matched: entry };
      }
    }
    return { matched: null, lockedOrInvalidReason: 'Invalid or expired password reset link.' };
  }

  const email = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';
  const cleanedCode = typeof params.code === 'string' ? normalizeResetCode(params.code) : '';
  if (!email || cleanedCode.length < 4) {
    return { matched: null, lockedOrInvalidReason: 'Enter your email address and verification code.' };
  }

  const emailEntry = passwordResetTokens.find((entry) => entry.email.toLowerCase() === email);
  if (!emailEntry) {
    return { matched: null, lockedOrInvalidReason: 'Invalid or expired verification code.' };
  }
  if (emailEntry.attempts >= MAX_RESET_VERIFY_ATTEMPTS) {
    return { matched: null, lockedOrInvalidReason: 'Maximum verification attempts exceeded. Request a new recovery email.' };
  }

  const codeDigest = sha256Hex(cleanedCode);
  if (!timingSafeHexEqual(codeDigest, emailEntry.codeHashHex)) {
    emailEntry.attempts += 1;
    if (emailEntry.attempts >= MAX_RESET_VERIFY_ATTEMPTS) {
      emailEntry.used = true;
    }
    persist();
    return {
      matched: null,
      lockedOrInvalidReason:
        emailEntry.attempts >= MAX_RESET_VERIFY_ATTEMPTS
          ? 'Maximum verification attempts exceeded. Request a new recovery email.'
          : 'Invalid or expired verification code.',
    };
  }

  return { matched: emailEntry };
}

export function verifyPasswordResetChallenge(params: {
  email?: string;
  code?: string;
  token?: string;
  clientIp?: string;
}): {
  ok: boolean;
  status?: 400 | 429;
  email?: string;
  expiresAt?: number;
  error?: string;
} {
  const clientIp = params.clientIp || 'unknown';
  if (!consumeRateLimit(resetVerifyRateMap, `vip:${clientIp}`, 20, RESET_RATE_WINDOW_MS)) {
    return { ok: false, status: 429, error: 'Too many verification attempts. Please wait a few minutes.' };
  }

  const { matched, lockedOrInvalidReason } = findMatchingResetEntry(params);
  if (!matched) {
    return { ok: false, status: 400, error: lockedOrInvalidReason || 'Invalid or expired verification challenge.' };
  }

  const account = accountsByUid.get(matched.uid);
  if (!account || account.status !== 'active' || account.role === 'ADMIN') {
    return { ok: false, status: 400, error: 'This account is not eligible for self-service password reset.' };
  }

  matched.verifiedAt = new Date().toISOString();
  persist();
  return {
    ok: true,
    email: matched.email,
    expiresAt: matched.exp,
  };
}

export function completePasswordReset(params: {
  email?: string;
  code?: string;
  token?: string;
  newPassword: string;
  confirmPassword?: string;
  clientIp?: string;
}): { ok: boolean; status?: 400 | 429; error?: string } {
  const clientIp = params.clientIp || 'unknown';
  if (!consumeRateLimit(resetVerifyRateMap, `cip:${clientIp}`, 15, RESET_RATE_WINDOW_MS)) {
    return { ok: false, status: 429, error: 'Too many password reset attempts. Please wait a few minutes.' };
  }

  if (typeof params.newPassword !== 'string' || params.newPassword.length < 8 || params.newPassword.length > 128) {
    return { ok: false, status: 400, error: 'New password must be between 8 and 128 characters long.' };
  }
  if (typeof params.confirmPassword === 'string' && params.newPassword !== params.confirmPassword) {
    return { ok: false, status: 400, error: 'New password and confirm password do not match.' };
  }

  const { matched, lockedOrInvalidReason } = findMatchingResetEntry(params);
  if (!matched) {
    return { ok: false, status: 400, error: lockedOrInvalidReason || 'Invalid or expired recovery challenge.' };
  }

  const account = accountsByUid.get(matched.uid);
  if (!account || account.status !== 'active' || account.role === 'ADMIN') {
    return { ok: false, status: 400, error: 'Account is ineligible for self-service password reset.' };
  }

  const { salt, hash } = createPasswordHash(params.newPassword);
  account.passwordSalt = salt;
  account.passwordHash = hash;
  account.sessionVersion = (account.sessionVersion ?? 1) + 1;
  account.updatedAt = new Date().toISOString();

  // Invalidate single-use token and any other outstanding tokens for this user
  passwordResetTokens = passwordResetTokens.filter((t) => t.uid !== account.uid);

  appendAuditLog({
    actorUid: account.uid,
    actorEmail: account.email,
    actorRole: account.role,
    action: 'PASSWORD_RESET_COMPLETED',
    module: 'Authentication',
    targetUid: account.uid,
    details: 'Password updated via email-verified recovery; prior active sessions invalidated.',
  });
  return { ok: true };
}

export function getAccountByUid(uid: string): StoredAccountRecord | undefined {
  return accountsByUid.get(uid);
}

export function listAllUsers(): SafeUserDTO[] {
  return Array.from(accountsByUid.values())
    .map(toSafeUser)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function adminCreateUser(
  actor: VerifiedSessionPayload,
  params: {
    email: string;
    username?: string;
    password: string;
    displayName: string;
    role: UserRole;
    professionalDetails?: ProfessionalDetails;
    patientProfile?: PatientProfileDetails;
  },
): { ok: boolean; error?: string; user?: SafeUserDTO } {
  const email = params.email.trim().toLowerCase();
  if (uidByEmail.has(email)) return { ok: false, error: 'Email already exists.' };
  let username: string | undefined;
  if (params.username && params.username.trim().length > 0) {
    const check = validateUsername(params.username);
    if (!check.ok) return { ok: false, error: check.error };
    if (uidByUsername.has(check.normalized)) return { ok: false, error: 'Username is already taken.' };
    username = check.normalized;
  }
  const now = new Date().toISOString();
  const { salt, hash } = createPasswordHash(params.password);
  const uid = makeUid(params.role === 'ADMIN' ? 'adm' : params.role === 'HEALTHCARE_PROFESSIONAL' ? 'pro' : 'pat');
  const record: StoredAccountRecord = {
    uid,
    username,
    email,
    displayName: params.displayName.trim().slice(0, 80),
    role: params.role,
    status: 'active',
    permissions: [...DEFAULT_ROLE_PERMISSIONS[params.role]],
    passwordSalt: salt,
    passwordHash: hash,
    patientProfile: params.patientProfile,
    professionalDetails: params.professionalDetails,
    createdAt: now,
    updatedAt: now,
  };
  accountsByUid.set(uid, record);
  uidByEmail.set(email, uid);
  if (username) uidByUsername.set(username, uid);
  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'ADMIN_CREATE_USER',
    module: 'Administration',
    targetUid: uid,
    details: `Created ${params.role} account for ${email}.`,
  });
  return { ok: true, user: toSafeUser(record) };
}

export function adminUpdateUser(
  actor: VerifiedSessionPayload,
  targetUid: string,
  patch: {
    displayName?: string;
    role?: UserRole;
    patientProfile?: PatientProfileDetails;
    professionalDetails?: ProfessionalDetails;
  },
): { ok: boolean; error?: string; user?: SafeUserDTO } {
  const acc = accountsByUid.get(targetUid);
  if (!acc) return { ok: false, error: 'User not found.' };
  if (patch.displayName) acc.displayName = patch.displayName.trim().slice(0, 80);
  if (patch.role && patch.role !== acc.role) {
    acc.role = patch.role;
    acc.permissions = [...DEFAULT_ROLE_PERMISSIONS[patch.role]];
  }
  if (patch.patientProfile) acc.patientProfile = { ...acc.patientProfile, ...patch.patientProfile };
  if (patch.professionalDetails) acc.professionalDetails = { ...acc.professionalDetails, ...patch.professionalDetails };
  acc.updatedAt = new Date().toISOString();
  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'ADMIN_UPDATE_USER',
    module: 'Administration',
    targetUid: acc.uid,
    details: `Updated account details for ${acc.email} (role: ${acc.role}).`,
  });
  return { ok: true, user: toSafeUser(acc) };
}

export function adminDeleteUser(
  actor: VerifiedSessionPayload,
  targetUid: string,
): { ok: boolean; error?: string } {
  if (actor.uid === targetUid) {
    return { ok: false, error: 'You cannot delete your own active administrator account.' };
  }
  const acc = accountsByUid.get(targetUid);
  if (!acc) return { ok: false, error: 'User not found.' };
  accountsByUid.delete(targetUid);
  uidByEmail.delete(acc.email);
  if (acc.username) uidByUsername.delete(acc.username);
  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'ADMIN_DELETE_USER',
    module: 'Administration',
    targetUid,
    details: `Removed user account ${acc.email} (${acc.role}).`,
  });
  return { ok: true };
}

export function adminSetAccountStatus(
  actor: VerifiedSessionPayload,
  targetUid: string,
  nextStatus: AccountStatus,
  reason?: string,
): { ok: boolean; error?: string; user?: SafeUserDTO } {
  if (actor.uid === targetUid && nextStatus === 'suspended') {
    return { ok: false, error: 'You cannot suspend your own active administrator account.' };
  }
  const acc = accountsByUid.get(targetUid);
  if (!acc) return { ok: false, error: 'User not found.' };
  acc.status = nextStatus;
  if (nextStatus === 'rejected' && reason) {
    acc.professionalDetails = { ...acc.professionalDetails, rejectionReason: reason.slice(0, 240) };
  }
  if (nextStatus === 'active' && acc.professionalDetails?.rejectionReason) {
    delete acc.professionalDetails.rejectionReason;
  }
  acc.updatedAt = new Date().toISOString();

  const actionMap: Record<AccountStatus, string> = {
    active: acc.role === 'HEALTHCARE_PROFESSIONAL' ? 'ADMIN_APPROVE_OR_RESTORE' : 'ADMIN_RESTORE_USER',
    suspended: 'ADMIN_SUSPEND_USER',
    rejected: 'ADMIN_REJECT_PROFESSIONAL',
    pending_approval: 'ADMIN_MARK_PENDING',
  };
  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: actionMap[nextStatus],
    module: 'Administration',
    targetUid,
    details: `Status changed to ${nextStatus} for ${acc.email}${reason ? ` — ${reason}` : ''}.`,
  });
  return { ok: true, user: toSafeUser(acc) };
}

export function adminTogglePermission(
  actor: VerifiedSessionPayload,
  targetUid: string,
  permission: PermissionKey,
  grant: boolean,
): { ok: boolean; error?: string; user?: SafeUserDTO } {
  const acc = accountsByUid.get(targetUid);
  if (!acc) return { ok: false, error: 'User not found.' };
  if (acc.role === 'USER' && (permission === 'analytics_access' || permission === 'dataset_access')) {
    return { ok: false, error: 'Analytics and system governance permissions are restricted to authorized roles.' };
  }
  if (acc.role === 'HEALTHCARE_PROFESSIONAL' && permission === 'dataset_access') {
    return { ok: false, error: 'System governance registry permissions are restricted to administrators.' };
  }
  const set = new Set(acc.permissions);
  if (grant) set.add(permission);
  else set.delete(permission);
  acc.permissions = Array.from(set);
  acc.updatedAt = new Date().toISOString();
  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: grant ? 'ADMIN_GRANT_PERMISSION' : 'ADMIN_REVOKE_PERMISSION',
    module: 'Access Control',
    targetUid,
    details: `${grant ? 'Granted' : 'Revoked'} "${permission}" for ${acc.email}.`,
  });
  return { ok: true, user: toSafeUser(acc) };
}

export function updateOwnProfile(
  uid: string,
  patch: {
    displayName?: string;
    patientProfile?: PatientProfileDetails;
    professionalDetails?: ProfessionalDetails;
  },
): { ok: boolean; error?: string; user?: SafeUserDTO } {
  const acc = accountsByUid.get(uid);
  if (!acc) return { ok: false, error: 'Account not found.' };
  if (patch.displayName) acc.displayName = patch.displayName.trim().slice(0, 80);
  if (patch.patientProfile) acc.patientProfile = { ...acc.patientProfile, ...patch.patientProfile };
  if (patch.professionalDetails && acc.role === 'HEALTHCARE_PROFESSIONAL') {
    const { rejectionReason: _omit, ...allowed } = patch.professionalDetails;
    void _omit;
    acc.professionalDetails = { ...acc.professionalDetails, ...allowed };
  }
  acc.updatedAt = new Date().toISOString();
  appendHealthHistory({
    ownerId: uid,
    category: 'profile',
    title: 'Profile Updated',
    summary: `Updated profile details for ${acc.displayName}.`,
  });
  appendAuditLog({
    actorUid: uid,
    actorEmail: acc.email,
    actorRole: acc.role,
    action: 'PROFILE_UPDATED',
    module: 'Profile',
    targetUid: uid,
    details: 'User updated personal profile information.',
  });
  return { ok: true, user: toSafeUser(acc) };
}

export function getAuditLogsFiltered(params?: {
  q?: string;
  role?: string;
  action?: string;
  page?: number;
  limit?: number;
}) {
  const q = (params?.q ?? '').trim().toLowerCase();
  const role = (params?.role ?? '').trim().toUpperCase();
  const action = (params?.action ?? '').trim().toUpperCase();
  const limit = Math.min(Math.max(Number(params?.limit) || 25, 5), 250);
  const page = Math.max(Number(params?.page) || 1, 1);

  const filtered = auditLogs.filter((entry) => {
    if (role && role !== 'ALL' && entry.actorRole.toUpperCase() !== role) return false;
    if (action && action !== 'ALL' && !entry.action.toUpperCase().includes(action)) return false;
    if (q) {
      const hay = `${entry.actorEmail} ${entry.action} ${entry.module} ${entry.details} ${entry.actorRole}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;
  const logs = filtered.slice(start, start + limit);
  const availableActions = Array.from(new Set(auditLogs.map((l) => l.action))).sort();

  return {
    logs,
    total,
    page: safePage,
    limit,
    totalPages,
    availableActions,
  };
}

export function getAuditLogs(limit = 200): AuditLogEntry[] {
  return auditLogs.slice(0, limit);
}

export function getHealthHistoryForUser(uid: string): HealthHistoryItem[] {
  return healthHistory
    .filter((item) => item.ownerId === uid)
    .map((item) => ({ ...item, timestamp: item.createdAt }));
}

// ---------------------------------------------------------------------------
// Assessments (Rule-based, persistent per patient)
// ---------------------------------------------------------------------------

export function saveAssessmentRecord(
  ownerId: string,
  input: Omit<PersistedAssessmentRecord, 'id' | 'ownerId' | 'createdAt'>,
): PersistedAssessmentRecord {
  const record: PersistedAssessmentRecord = {
    id: `asmt-${crypto.randomBytes(5).toString('hex')}`,
    ownerId,
    ...input,
    createdAt: new Date().toISOString(),
  };
  assessments.unshift(record);
  if (assessments.length > 1000) assessments.length = 1000;
  appendHealthHistory({
    ownerId,
    category: 'assessment',
    title: `${record.title}: ${record.scoreLabel}`,
    summary: `${record.riskBand.toUpperCase()} band · ${record.methodology}`,
  });
  persist();
  return record;
}

export function listAssessmentsForUser(ownerId: string): PersistedAssessmentRecord[] {
  return assessments.filter((a) => a.ownerId === ownerId);
}

// ---------------------------------------------------------------------------
// Saved Exercises (strictly patient-private)
// ---------------------------------------------------------------------------

export function saveExerciseItem(
  ownerId: string,
  input: Omit<SavedExerciseRecord, 'id' | 'ownerId' | 'createdAt'>,
): SavedExerciseRecord {
  const record: SavedExerciseRecord = {
    id: `ex-${crypto.randomBytes(5).toString('hex')}`,
    ownerId,
    ...input,
    createdAt: new Date().toISOString(),
  };
  savedExercises.unshift(record);
  if (savedExercises.length > 500) savedExercises.length = 500;
  appendHealthHistory({
    ownerId,
    category: 'fitness',
    title: `Saved Exercise: ${record.name}`,
    summary: `${record.intensity} · ${record.duration} · ${record.frequency}`,
  });
  persist();
  return record;
}

export function listSavedExercises(ownerId: string): SavedExerciseRecord[] {
  return savedExercises.filter((e) => e.ownerId === ownerId);
}

export function deleteSavedExercise(ownerId: string, id: string): boolean {
  const idx = savedExercises.findIndex((e) => e.id === id);
  if (idx === -1) return false;
  if (savedExercises[idx].ownerId !== ownerId) return false;
  savedExercises.splice(idx, 1);
  persist();
  return true;
}

// ---------------------------------------------------------------------------
// Saved Dietary Plans (strictly patient-private)
// ---------------------------------------------------------------------------

export function saveDietPlan(
  ownerId: string,
  input: Omit<SavedDietPlanRecord, 'id' | 'ownerId' | 'createdAt'>,
): SavedDietPlanRecord {
  const record: SavedDietPlanRecord = {
    id: `diet-${crypto.randomBytes(5).toString('hex')}`,
    ownerId,
    ...input,
    createdAt: new Date().toISOString(),
  };
  savedDietPlans.unshift(record);
  if (savedDietPlans.length > 500) savedDietPlans.length = 500;
  appendHealthHistory({
    ownerId,
    category: 'nutrition',
    title: `Saved Dietary Plan: ${record.title}`,
    summary: `${record.regionStyle} · ~${record.estimatedCalories} kcal/day · ${record.proteinG}g protein`,
  });
  persist();
  return record;
}

export function listSavedDietPlans(ownerId: string): SavedDietPlanRecord[] {
  return savedDietPlans.filter((d) => d.ownerId === ownerId);
}

export function deleteSavedDietPlan(ownerId: string, id: string): boolean {
  const idx = savedDietPlans.findIndex((d) => d.id === id);
  if (idx === -1) return false;
  if (savedDietPlans[idx].ownerId !== ownerId) return false;
  savedDietPlans.splice(idx, 1);
  persist();
  return true;
}

// ---------------------------------------------------------------------------
// Patient-Doctor Consultations & Messaging (strict participant-only clinical data)
// ---------------------------------------------------------------------------

export function listApprovedProfessionals(query?: string): ApprovedProfessionalDTO[] {
  const q = (query ?? '').trim().toLowerCase();
  return Array.from(accountsByUid.values())
    .filter((acc) => acc.role === 'HEALTHCARE_PROFESSIONAL' && acc.status === 'active')
    .map((acc) => ({
      uid: acc.uid,
      displayName: acc.displayName,
      specialty: acc.professionalDetails?.specialty || 'General Medicine',
      institution: acc.professionalDetails?.institution || 'Independent Practice',
      yearsExperience: acc.professionalDetails?.yearsExperience,
    }))
    .filter((pro) => {
      if (!q) return true;
      return `${pro.displayName} ${pro.specialty} ${pro.institution}`.toLowerCase().includes(q);
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export function createConsultationRequest(params: {
  patient: VerifiedSessionPayload;
  doctorUid: string;
  reason: string;
  consentGranted: boolean;
  sharedScopes: SharedDataScope[];
}): { ok: boolean; status?: 400 | 403 | 404; error?: string; consultation?: ConsultationRecord } {
  if (params.patient.role !== 'USER') {
    return { ok: false, status: 403, error: 'Only patient accounts can request doctor consultations.' };
  }
  if (!params.consentGranted) {
    return { ok: false, status: 400, error: 'Explicit patient consent is required to request a consultation.' };
  }
  const doctor = accountsByUid.get(params.doctorUid);
  if (!doctor || doctor.role !== 'HEALTHCARE_PROFESSIONAL' || doctor.status !== 'active') {
    return { ok: false, status: 404, error: 'Selected healthcare professional is not available.' };
  }

  const now = new Date().toISOString();
  const record: ConsultationRecord = {
    id: `cons-${crypto.randomBytes(5).toString('hex')}`,
    patientUid: params.patient.uid,
    patientName: params.patient.displayName,
    doctorUid: doctor.uid,
    doctorName: doctor.displayName,
    doctorSpecialty: doctor.professionalDetails?.specialty || 'General Medicine',
    reason: params.reason.trim().slice(0, 600),
    status: 'requested',
    consentGranted: true,
    sharedScopes: Array.from(new Set(params.sharedScopes)),
    createdAt: now,
    updatedAt: now,
  };
  consultations.unshift(record);
  appendHealthHistory({
    ownerId: params.patient.uid,
    category: 'consultation',
    title: `Consultation Requested with ${doctor.displayName}`,
    summary: `Specialty: ${record.doctorSpecialty} · Shared scopes: ${record.sharedScopes.join(', ') || 'none'}`,
  });
  appendAuditLog({
    actorUid: params.patient.uid,
    actorEmail: params.patient.email,
    actorRole: params.patient.role,
    action: 'CONSULTATION_REQUESTED',
    module: 'Consultations',
    targetUid: doctor.uid,
    details: `Consultation ${record.id} requested (scopes: ${record.sharedScopes.join(', ') || 'none'}).`,
  });
  persist();
  return { ok: true, consultation: record };
}

export function listConsultationsForUser(session: VerifiedSessionPayload) {
  if (session.role === 'ADMIN') {
    return []; // ADMIN uses metadata-only governance endpoint
  }
  const list = consultations.filter((c) =>
    session.role === 'USER' ? c.patientUid === session.uid : c.doctorUid === session.uid,
  );
  return list
    .map((c) => {
      const cMsgs = messages.filter((m) => m.consultationId === c.id);
      const unreadCount = cMsgs.filter(
        (m) => m.senderUid !== session.uid && !m.readByUids.includes(session.uid),
      ).length;
      const lastMessageAt = cMsgs.length > 0 ? cMsgs[cMsgs.length - 1].createdAt : c.updatedAt;
      return {
        ...c,
        messageCount: cMsgs.length,
        unreadCount,
        lastMessageAt,
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getConsultationForViewer(
  session: VerifiedSessionPayload,
  consultationId: string,
): {
  ok: boolean;
  status?: 403 | 404;
  error?: string;
  consultation?: ConsultationRecord;
  messages?: ConsultationMessageRecord[];
} {
  const cons = consultations.find((c) => c.id === consultationId);
  if (!cons) return { ok: false, status: 404, error: 'Consultation not found.' };
  const isParticipant = cons.patientUid === session.uid || cons.doctorUid === session.uid;
  if (!isParticipant) {
    return {
      ok: false,
      status: 403,
      error: 'Clinical consultation messages are strictly private to the assigned patient and healthcare professional.',
    };
  }
  const cMsgs = messages.filter((m) => m.consultationId === cons.id);
  return { ok: true, consultation: cons, messages: cMsgs };
}

export function updateConsultationStatus(
  session: VerifiedSessionPayload,
  consultationId: string,
  action: 'accept' | 'decline' | 'close',
  declineReason?: string,
): { ok: boolean; status?: 400 | 403 | 404; error?: string; consultation?: ConsultationRecord } {
  const cons = consultations.find((c) => c.id === consultationId);
  if (!cons) return { ok: false, status: 404, error: 'Consultation not found.' };

  if (action === 'accept' || action === 'decline') {
    if (session.role !== 'HEALTHCARE_PROFESSIONAL' || cons.doctorUid !== session.uid) {
      return { ok: false, status: 403, error: 'Only the assigned healthcare professional can accept or decline.' };
    }
    if (cons.status !== 'requested') {
      return { ok: false, status: 400, error: `Cannot ${action} a consultation in "${cons.status}" status.` };
    }
    cons.status = action === 'accept' ? 'accepted' : 'declined';
    if (action === 'decline' && declineReason) {
      cons.declineReason = declineReason.trim().slice(0, 240);
    }
  } else {
    if (cons.patientUid !== session.uid && cons.doctorUid !== session.uid) {
      return { ok: false, status: 403, error: 'Only consultation participants can close this consultation.' };
    }
    cons.status = 'closed';
    cons.closedAt = new Date().toISOString();
  }

  cons.updatedAt = new Date().toISOString();
  appendAuditLog({
    actorUid: session.uid,
    actorEmail: session.email,
    actorRole: session.role,
    action: `CONSULTATION_${action.toUpperCase()}`,
    module: 'Consultations',
    targetUid: session.uid === cons.doctorUid ? cons.patientUid : cons.doctorUid,
    details: `Consultation ${cons.id} transitioned to ${cons.status}.`,
  });
  persist();
  return { ok: true, consultation: cons };
}

export function addConsultationMessage(
  session: VerifiedSessionPayload,
  consultationId: string,
  body: string,
): { ok: boolean; status?: 400 | 403 | 404; error?: string; message?: ConsultationMessageRecord } {
  const cons = consultations.find((c) => c.id === consultationId);
  if (!cons) return { ok: false, status: 404, error: 'Consultation not found.' };
  const isParticipant = cons.patientUid === session.uid || cons.doctorUid === session.uid;
  if (!isParticipant || (session.role !== 'USER' && session.role !== 'HEALTHCARE_PROFESSIONAL')) {
    return { ok: false, status: 403, error: 'Only assigned participants can exchange messages in this consultation.' };
  }
  if (cons.status !== 'accepted') {
    return { ok: false, status: 400, error: `Messaging is available only while a consultation is accepted (current: ${cons.status}).` };
  }
  const trimmed = body.trim();
  if (trimmed.length < 1 || trimmed.length > 2000) {
    return { ok: false, status: 400, error: 'Message must be between 1 and 2000 characters.' };
  }
  const now = new Date().toISOString();
  const msg: ConsultationMessageRecord = {
    id: `msg-${crypto.randomBytes(5).toString('hex')}`,
    consultationId: cons.id,
    senderUid: session.uid,
    senderName: session.displayName,
    senderRole: session.role,
    body: trimmed,
    createdAt: now,
    readByUids: [session.uid],
  };
  messages.push(msg);
  cons.updatedAt = now;
  persist();
  return { ok: true, message: msg };
}

export function markConsultationRead(session: VerifiedSessionPayload, consultationId: string): boolean {
  const cons = consultations.find((c) => c.id === consultationId);
  if (!cons) return false;
  if (cons.patientUid !== session.uid && cons.doctorUid !== session.uid) return false;
  let changed = false;
  for (const m of messages) {
    if (m.consultationId === consultationId && !m.readByUids.includes(session.uid)) {
      m.readByUids.push(session.uid);
      changed = true;
    }
  }
  if (changed) persist();
  return true;
}

export function getSharedRecordsForDoctor(
  session: VerifiedSessionPayload,
  consultationId: string,
): { ok: boolean; status?: 403 | 404; error?: string; records?: Record<string, unknown> } {
  const cons = consultations.find((c) => c.id === consultationId);
  if (!cons) return { ok: false, status: 404, error: 'Consultation not found.' };
  if (session.role !== 'HEALTHCARE_PROFESSIONAL' || cons.doctorUid !== session.uid) {
    return { ok: false, status: 403, error: 'Only the assigned healthcare professional may view consented shared records.' };
  }
  if (!cons.consentGranted || cons.status === 'declined') {
    return { ok: false, status: 403, error: 'Patient consent is not active for this consultation.' };
  }
  const patient = accountsByUid.get(cons.patientUid);
  const scopes = new Set(cons.sharedScopes);
  const records: Record<string, unknown> = {
    patientName: cons.patientName,
    sharedScopes: cons.sharedScopes,
    consultationStatus: cons.status,
  };
  if (scopes.has('profile') && patient) {
    records.profile = patient.patientProfile ?? {};
  }
  if (scopes.has('assessments')) {
    records.assessments = assessments.filter((a) => a.ownerId === cons.patientUid).slice(0, 20);
  }
  if (scopes.has('preventive')) {
    records.preventivePlans = preventivePlans.filter((p) => p.ownerId === cons.patientUid).slice(0, 10);
  }
  if (scopes.has('medicines')) {
    records.savedMedicines = savedMedicines.filter((m) => m.ownerId === cons.patientUid).slice(0, 15);
  }
  if (scopes.has('exercises')) {
    records.savedExercises = savedExercises.filter((e) => e.ownerId === cons.patientUid).slice(0, 15);
  }
  if (scopes.has('nutrition')) {
    records.savedDietPlans = savedDietPlans.filter((d) => d.ownerId === cons.patientUid).slice(0, 10);
  }
  return { ok: true, records };
}

export function listConsultationGovernanceMetadata(): ConsultationGovernanceDTO[] {
  return consultations.map((c) => ({
    id: c.id,
    patientUid: c.patientUid,
    doctorUid: c.doctorUid,
    doctorSpecialty: c.doctorSpecialty,
    status: c.status,
    consentGranted: c.consentGranted,
    sharedScopes: [...c.sharedScopes],
    messageCount: messages.filter((m) => m.consultationId === c.id).length,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    closedAt: c.closedAt,
  }));
}

// ---------------------------------------------------------------------------
// Privacy-Preserving Platform Analytics Event Ingestion & Queries
// ---------------------------------------------------------------------------

export function hashVisitorIdentifier(rawVisitorId: string): string {
  const safe = rawVisitorId.trim().slice(0, 128) || 'anonymous';
  return crypto.createHmac('sha256', SESSION_SECRET).update(safe).digest('hex').slice(0, 24);
}

export function recordAnalyticsEvent(input: {
  eventType: AnalyticsEventType;
  page?: string;
  module?: string;
  session?: VerifiedSessionPayload | null;
  visitorId?: string;
  sessionId?: string;
  userAgent?: string | null;
  countryCode?: string;
  status?: 'success' | 'failure';
  roleOverride?: 'ADMIN' | 'HEALTHCARE_PROFESSIONAL' | 'USER' | 'ANONYMOUS';
}): AnalyticsEventRecord {
  const page = input.page ? input.page.slice(0, 120) : undefined;
  const resolvedModule = input.module || (page ? normalizeModuleFromPath(page) : 'Platform');
  const visitorSeed = input.visitorId || input.session?.uid || 'server-event';
  const visitorHash = hashVisitorIdentifier(visitorSeed);
  const sessionId = (input.sessionId || input.session?.jti || `srv-${visitorHash.slice(0, 8)}`).slice(0, 64);

  const event: AnalyticsEventRecord = {
    id: `ev-${crypto.randomBytes(5).toString('hex')}`,
    timestamp: new Date().toISOString(),
    eventType: input.eventType,
    module: resolvedModule.slice(0, 60),
    page,
    userRole: input.roleOverride ?? input.session?.role ?? 'ANONYMOUS',
    userUid: input.session?.uid,
    visitorHash,
    sessionId,
    deviceCategory: classifyDeviceCategory(input.userAgent),
    countryCode: input.countryCode && /^[A-Za-z]{2}$/.test(input.countryCode)
      ? input.countryCode.toUpperCase()
      : undefined,
    status: input.status ?? 'success',
  };

  analyticsEvents.unshift(event);
  // Bounded retention policy: retain most recent 10,000 non-clinical metadata events
  if (analyticsEvents.length > 10000) analyticsEvents.length = 10000;
  persist();
  return event;
}

export function getGlobalHealthCache(): GlobalHealthCacheShape | null {
  return globalHealthCache;
}

export function setGlobalHealthCache(next: GlobalHealthCacheShape): void {
  globalHealthCache = next;
  persist();
}

export function getRecentAnalyticsFeed(session: VerifiedSessionPayload, limit = 40) {
  const max = Math.min(Math.max(Number(limit) || 40, 5), 100);
  if (session.role === 'ADMIN') {
    return analyticsEvents.slice(0, max).map((e) => ({
      id: e.id,
      timestamp: e.timestamp,
      eventType: e.eventType,
      module: e.module,
      page: e.page,
      userRole: e.userRole,
      deviceCategory: e.deviceCategory,
      status: e.status,
    }));
  }
  // Professionals see only their own events (never other users' or platform-wide metadata)
  return analyticsEvents
    .filter((e) => e.userUid === session.uid)
    .slice(0, max)
    .map((e) => ({
      id: e.id,
      timestamp: e.timestamp,
      eventType: e.eventType,
      module: e.module,
      page: e.page,
      userRole: e.userRole,
      deviceCategory: e.deviceCategory,
      status: e.status,
    }));
}

export function getModuleDrilldownAnalytics(moduleName: string, options: AnalyticsFilterOptions) {
  const agg = aggregateAnalyticsEvents(analyticsEvents, {
    ...options,
    module: moduleName,
    totalRegisteredUsers: accountsByUid.size,
  });
  const recent = analyticsEvents
    .filter((e) => e.module === moduleName)
    .slice(0, 25)
    .map((e) => ({
      id: e.id,
      timestamp: e.timestamp,
      eventType: e.eventType,
      userRole: e.userRole,
      deviceCategory: e.deviceCategory,
      status: e.status,
    }));
  return {
    module: moduleName,
    window: agg.window,
    totalEvents: agg.moduleRanking.reduce((acc, m) => acc + m.events, 0),
    uniqueUsers: agg.moduleRanking[0]?.uniqueUsers ?? 0,
    byRole: agg.moduleRanking[0]?.byRole ?? {},
    dailyTrends: agg.dailyTrends,
    features: agg.featureUsage,
    recentEvents: recent,
  };
}

// ---------------------------------------------------------------------------
// Preventive Healthcare & Screening Plans (patient-private, consent-shareable)
// ---------------------------------------------------------------------------

export function savePreventivePlan(
  ownerId: string,
  input: PreventivePlanInput,
  plan: GeneratedPreventivePlan,
): SavedPreventivePlanRecord {
  const now = new Date().toISOString();
  const record: SavedPreventivePlanRecord = {
    id: `prev-${crypto.randomBytes(5).toString('hex')}`,
    ownerId,
    input,
    plan,
    professionalNotes: [],
    createdAt: now,
    updatedAt: now,
  };
  preventivePlans.unshift(record);
  if (preventivePlans.length > 500) preventivePlans.length = 500;
  appendHealthHistory({
    ownerId,
    category: 'preventive',
    title: `Saved Preventive Plan: ${plan.title}`,
    summary: `${plan.recommendations.length} guideline-based screening discussions · ${plan.countryLabel}`,
  });
  persist();
  return record;
}

export function listPreventivePlansForUser(ownerId: string): SavedPreventivePlanRecord[] {
  return preventivePlans.filter((p) => p.ownerId === ownerId);
}

export function updatePreventivePlan(
  ownerId: string,
  id: string,
  input: PreventivePlanInput,
  plan: GeneratedPreventivePlan,
): SavedPreventivePlanRecord | null {
  const existing = preventivePlans.find((p) => p.id === id);
  if (!existing || existing.ownerId !== ownerId) return null;
  existing.input = input;
  existing.plan = plan;
  existing.updatedAt = new Date().toISOString();
  appendHealthHistory({
    ownerId,
    category: 'preventive',
    title: `Updated Preventive Plan: ${plan.title}`,
    summary: `${plan.recommendations.length} screening topics · ${plan.countryLabel}`,
  });
  persist();
  return existing;
}

export function deletePreventivePlan(ownerId: string, id: string): boolean {
  const idx = preventivePlans.findIndex((p) => p.id === id);
  if (idx === -1 || preventivePlans[idx].ownerId !== ownerId) return false;
  preventivePlans.splice(idx, 1);
  persist();
  return true;
}

export function addProfessionalNoteToPreventivePlan(
  doctorSession: VerifiedSessionPayload,
  consultationId: string,
  planId: string,
  noteText: string,
): { ok: boolean; status?: 400 | 403 | 404; error?: string; plan?: SavedPreventivePlanRecord } {
  const cons = consultations.find((c) => c.id === consultationId);
  if (!cons) return { ok: false, status: 404, error: 'Consultation not found.' };
  if (doctorSession.role !== 'HEALTHCARE_PROFESSIONAL' || cons.doctorUid !== doctorSession.uid) {
    return { ok: false, status: 403, error: 'Only the assigned healthcare professional may add preventive advice.' };
  }
  if (!cons.consentGranted || !cons.sharedScopes.includes('preventive')) {
    return { ok: false, status: 403, error: 'Patient has not granted consent to share preventive care plans.' };
  }
  const plan = preventivePlans.find((p) => p.id === planId && p.ownerId === cons.patientUid);
  if (!plan) return { ok: false, status: 404, error: 'Preventive care plan not found for this patient.' };
  const cleaned = noteText.trim().slice(0, 1200);
  if (cleaned.length < 3) return { ok: false, status: 400, error: 'Please write a short clinical note (min 3 characters).' };
  plan.professionalNotes = plan.professionalNotes ?? [];
  plan.professionalNotes.unshift({
    id: `pnote-${crypto.randomBytes(4).toString('hex')}`,
    authorUid: doctorSession.uid,
    authorName: doctorSession.displayName,
    note: cleaned,
    createdAt: new Date().toISOString(),
  });
  plan.updatedAt = new Date().toISOString();
  persist();
  return { ok: true, plan };
}

export function getAuthorizedPreventivePlansForConsultation(
  doctorSession: VerifiedSessionPayload,
  consultationId: string,
): { ok: boolean; status?: 403 | 404; error?: string; plans?: SavedPreventivePlanRecord[] } {
  const cons = consultations.find((c) => c.id === consultationId);
  if (!cons) return { ok: false, status: 404, error: 'Consultation not found.' };
  if (doctorSession.role !== 'HEALTHCARE_PROFESSIONAL' || cons.doctorUid !== doctorSession.uid) {
    return { ok: false, status: 403, error: 'Only the assigned healthcare professional may access consented plans.' };
  }
  if (!cons.consentGranted || !cons.sharedScopes.includes('preventive')) {
    return { ok: false, status: 403, error: 'Patient has not shared preventive plans for this consultation.' };
  }
  return { ok: true, plans: preventivePlans.filter((p) => p.ownerId === cons.patientUid) };
}

// ---------------------------------------------------------------------------
// Analytics Aggregation (ADMIN: platform-wide, PROFESSIONAL: assigned patients only)
// ---------------------------------------------------------------------------

export function getAnalyticsForRole(
  session: VerifiedSessionPayload,
  options?: AnalyticsFilterOptions,
) {
  const filterOpts: AnalyticsFilterOptions = options ?? { range: '30d' };

  if (session.role === 'ADMIN') {
    const allAccounts = Array.from(accountsByUid.values());
    const roleCounts = {
      ADMIN: allAccounts.filter((a) => a.role === 'ADMIN').length,
      HEALTHCARE_PROFESSIONAL: allAccounts.filter((a) => a.role === 'HEALTHCARE_PROFESSIONAL').length,
      USER: allAccounts.filter((a) => a.role === 'USER').length,
    };
    const pendingProfessionals = allAccounts.filter(
      (a) => a.role === 'HEALTHCARE_PROFESSIONAL' && a.status === 'pending_approval',
    ).length;

    const riskBandCounts = {
      low: assessments.filter((a) => a.riskBand === 'low').length,
      moderate: assessments.filter((a) => a.riskBand === 'moderate').length,
      elevated: assessments.filter((a) => a.riskBand === 'elevated').length,
    };

    const assessmentByCategory = new Map<string, number>();
    for (const a of assessments) {
      assessmentByCategory.set(a.category, (assessmentByCategory.get(a.category) ?? 0) + 1);
    }

    const consultationByStatus = {
      requested: consultations.filter((c) => c.status === 'requested').length,
      accepted: consultations.filter((c) => c.status === 'accepted').length,
      declined: consultations.filter((c) => c.status === 'declined').length,
      closed: consultations.filter((c) => c.status === 'closed').length,
    };

    const platform = aggregateAnalyticsEvents(analyticsEvents, {
      ...filterOpts,
      totalRegisteredUsers: allAccounts.length,
    });

    const recentEvents = analyticsEvents.slice(0, 35).map((e) => ({
      id: e.id,
      timestamp: e.timestamp,
      eventType: e.eventType,
      module: e.module,
      page: e.page,
      userRole: e.userRole,
      deviceCategory: e.deviceCategory,
      status: e.status,
    }));

    return {
      scope: 'platform' as const,
      summary: {
        totalAccounts: allAccounts.length,
        pendingProfessionals,
        totalAssessments: assessments.length,
        totalPreventivePlans: preventivePlans.length,
        totalConsultations: consultations.length,
        totalSavedPlans:
          savedMedicines.length +
          savedExercises.length +
          savedDietPlans.length +
          preventivePlans.length,
        auditEvents: auditLogs.length,
      },
      roleCounts,
      riskBandCounts,
      assessmentByCategory: Array.from(assessmentByCategory.entries()).map(([category, count]) => ({ category, count })),
      consultationByStatus,
      platform,
      recentEvents,
      updatedAt: new Date().toISOString(),
    };
  }

  // HEALTHCARE_PROFESSIONAL: strictly scoped to their own consultations & consented patients
  const myConsultations = consultations.filter((c) => c.doctorUid === session.uid);
  const authorizedPatientUids = new Set(
    myConsultations
      .filter((c) => c.consentGranted && (c.status === 'accepted' || c.status === 'closed') && c.sharedScopes.includes('assessments'))
      .map((c) => c.patientUid),
  );
  const preventivePatientUids = new Set(
    myConsultations
      .filter((c) => c.consentGranted && (c.status === 'accepted' || c.status === 'closed') && c.sharedScopes.includes('preventive'))
      .map((c) => c.patientUid),
  );
  const visibleAssessments = assessments.filter((a) => authorizedPatientUids.has(a.ownerId));
  const assessmentByCategory = new Map<string, number>();
  for (const a of visibleAssessments) {
    assessmentByCategory.set(a.category, (assessmentByCategory.get(a.category) ?? 0) + 1);
  }

  return {
    scope: 'assigned_patients' as const,
    summary: {
      totalAssignedConsultations: myConsultations.length,
      activeConsultations: myConsultations.filter((c) => c.status === 'accepted').length,
      pendingRequests: myConsultations.filter((c) => c.status === 'requested').length,
      consentedPatientsWithAssessments: authorizedPatientUids.size,
      consentedPreventivePlans: preventivePlans.filter((p) => preventivePatientUids.has(p.ownerId)).length,
      totalSharedAssessments: visibleAssessments.length,
    },
    riskBandCounts: {
      low: visibleAssessments.filter((a) => a.riskBand === 'low').length,
      moderate: visibleAssessments.filter((a) => a.riskBand === 'moderate').length,
      elevated: visibleAssessments.filter((a) => a.riskBand === 'elevated').length,
    },
    assessmentByCategory: Array.from(assessmentByCategory.entries()).map(([category, count]) => ({ category, count })),
    consultationByStatus: {
      requested: myConsultations.filter((c) => c.status === 'requested').length,
      accepted: myConsultations.filter((c) => c.status === 'accepted').length,
      declined: myConsultations.filter((c) => c.status === 'declined').length,
      closed: myConsultations.filter((c) => c.status === 'closed').length,
    },
    updatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Legacy wellness helpers (kept compatible for existing callers)
// ---------------------------------------------------------------------------

export function accountHasPermission(account: StoredAccountRecord, permission: PermissionKey): boolean {
  if (account.status !== 'active') return false;
  if (account.role === 'ADMIN') return true;
  if (permission === 'dataset_access') return false;
  if (permission === 'analytics_access' && account.role !== 'HEALTHCARE_PROFESSIONAL') return false;
  return account.permissions.includes(permission);
}

export function getUserWellnessState(uid: string) {
  const account = accountsByUid.get(uid);
  if (!account) {
    return {
      savedMedicines: [],
      savedExercises: [],
      savedDietPlans: [],
      preventivePlans: [],
      assessments: [],
    };
  }
  return {
    savedMedicines: savedMedicines.filter((m) => m.ownerId === uid),
    savedExercises: accountHasPermission(account, 'wellness_access')
      ? savedExercises.filter((e) => e.ownerId === uid)
      : [],
    savedDietPlans: accountHasPermission(account, 'wellness_access')
      ? savedDietPlans.filter((d) => d.ownerId === uid)
      : [],
    preventivePlans: accountHasPermission(account, 'preventive_access')
      ? preventivePlans.filter((p) => p.ownerId === uid)
      : [],
    assessments: accountHasPermission(account, 'risk_assessment')
      ? assessments.filter((a) => a.ownerId === uid)
      : [],
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const session = extractSessionFromReq(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  (req as Request & { session?: VerifiedSessionPayload }).session = session;
  next();
}

export function requireRole(allowed: ServerUserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const session = extractSessionFromReq(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(session.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this resource.' });
      return;
    }
    (req as Request & { session?: VerifiedSessionPayload }).session = session;
    next();
  };
}

export function requirePermission(permission: PermissionKey) {
  return (req: Request, res: Response, next: NextFunction) => {
    const session = extractSessionFromReq(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const account = accountsByUid.get(session.uid);
    if (!account || account.status !== 'active') {
      res.status(401).json({ error: 'Active account session required.' });
      return;
    }
    if (!accountHasPermission(account, permission)) {
      res.status(403).json({
        error: `Access denied: "${permission}" permission is required for this module.`,
      });
      return;
    }
    (req as Request & { session?: VerifiedSessionPayload }).session = session;
    next();
  };
}
