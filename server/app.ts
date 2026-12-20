import express from 'express';
import { z } from 'zod';
import {
  addConsultationMessage,
  addProfessionalNoteToPreventivePlan,
  adminCreateUser,
  adminDeleteUser,
  adminSetAccountStatus,
  adminTogglePermission,
  adminUpdateUser,
  appendAuditLog,
  authenticateUser,
  completePasswordReset,
  createConsultationRequest,
  deletePreventivePlan,
  deleteSavedDietPlan,
  deleteSavedExercise,
  extractSessionFromReq,
  getAccountByUid,
  getAnalyticsForRole,
  getAuditLogsFiltered,
  getAuthorizedPreventivePlansForConsultation,
  getAuthStatus,
  getConsultationForViewer,
  getGlobalHealthCache,
  getHealthHistoryForUser,
  getModuleDrilldownAnalytics,
  getRecentAnalyticsFeed,
  getSharedRecordsForDoctor,
  getUserWellnessState,
  hasAnyAdminRecord,
  listAllUsers,
  listApprovedProfessionals,
  listAssessmentsForUser,
  listConsultationGovernanceMetadata,
  listConsultationsForUser,
  listPreventivePlansForUser,
  listSavedDietPlans,
  listSavedExercises,
  markConsultationRead,
  recordAnalyticsEvent,
  registerAccount,
  requestPasswordReset,
  requireAuth,
  requirePermission,
  requireRole,
  revokeSessionToken,
  saveAssessmentRecord,
  saveDietPlan,
  saveExerciseItem,
  savePreventivePlan,
  setGlobalHealthCache,
  setupInitialAdminAccount,
  signSessionToken,
  toSafeUser,
  updateConsultationStatus,
  updateOwnProfile,
  updatePreventivePlan,
  verifyPasswordResetChallenge,
  type VerifiedSessionPayload,
} from './auth.js';
import { inspectStoreHealth } from './store.js';
import { getStoragePersistenceStatus } from './postgresStore.js';
import { runMedicalInfoAssistant } from './gemini.js';
import { getPublicHealthFeeds } from './liveHealthData.js';
import {
  fetchGlobalIndicatorTrends,
  loadGlobalHealthIntelligence,
} from './globalHealthData.js';
import { getMlServiceStatus } from './mlBridge.js';
import {
  downloadAndValidateDataset,
  evaluateActiveMlModelForAssessment,
  getMlOverviewSummary,
  importTabularDatasetCsv,
  listFilteredDatasets,
  listTrainedModels,
  listTrainingJobs,
  runTrainingJob,
  setTrainedModelActive,
} from './mlStore.js';
import {
  CLINICAL_ASSESSMENT_DEFS,
  runClinicalAssessment,
  type ClinicalAssessmentId,
} from '../src/lib/clinicalAssessments.js';
import {
  generatePersonalizedDietPlan,
  generatePersonalizedExercisePlan,
} from '../src/lib/wellnessPlans.js';
import {
  generatePreventiveCarePlan,
  type PreventivePlanInput,
} from '../src/lib/preventivePlanner.js';
import type { AnalyticsEventType, AnalyticsRangeKey } from '../src/lib/analyticsLogic.js';
import type { DatasetAccessRequirement, DatasetCategory, MlAlgorithm } from '../src/data/mlTypes.js';
import type { PermissionKey, UserRole } from '../src/lib/authTypes.js';
import type { SharedDataScope } from './store.js';

export type AuthedReq = express.Request & { session?: VerifiedSessionPayload };

const userRoleSchema = z.enum(['ADMIN', 'HEALTHCARE_PROFESSIONAL', 'USER']);
const permissionSchema = z.enum([
  'preventive_access',
  'risk_assessment',
  'assistant_access',
  'anatomy_access',
  'analytics_access',
  'wellness_access',
  'history_access',
  'consultations_access',
  'dataset_access',
]);

const sharedScopeSchema = z.enum(['profile', 'assessments', 'preventive', 'medicines', 'exercises', 'nutrition']);

const loginSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(1).max(128),
  expectedRole: userRoleSchema.optional(),
});

const setupAdminSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  username: z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(8).max(128),
  confirmPassword: z.string().min(1).max(128),
  bootstrapPassword: z.string().max(256).optional(),
});

const patientProfileSchema = z.object({
  dateOfBirth: z.string().max(20).optional(),
  phone: z.string().max(40).optional(),
  bloodGroup: z.string().max(12).optional(),
  heightCm: z.number().min(40).max(260).optional(),
  weightKg: z.number().min(2).max(350).optional(),
  allergies: z.string().max(300).optional(),
  chronicConditions: z.string().max(300).optional(),
  emergencyContactName: z.string().max(80).optional(),
  emergencyContactPhone: z.string().max(40).optional(),
});

const professionalDetailsSchema = z.object({
  licenseNumber: z.string().max(80).optional(),
  specialty: z.string().max(100).optional(),
  institution: z.string().max(120).optional(),
  yearsExperience: z.number().min(0).max(70).optional(),
  phone: z.string().max(40).optional(),
});

const registerSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  displayName: z.string().min(2).max(80),
  requestedRole: z.enum(['USER', 'HEALTHCARE_PROFESSIONAL']),
  patientProfile: patientProfileSchema.optional(),
  professionalDetails: professionalDetailsSchema.optional(),
});

const forgotSchema = z.object({
  email: z.string().email().max(160),
});

const verifyResetSchema = z.object({
  email: z.string().email().max(160).optional(),
  code: z.string().min(4).max(32).optional(),
  token: z.string().min(20).max(256).optional(),
});

const resetSchema = z.object({
  email: z.string().email().max(160).optional(),
  code: z.string().min(4).max(32).optional(),
  token: z.string().min(20).max(256).optional(),
  newPassword: z.string().min(8).max(128),
  confirmPassword: z.string().min(8).max(128).optional(),
});

const adminCreateSchema = z.object({
  email: z.string().email().max(160),
  username: z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9._-]+$/).optional(),
  password: z.string().min(8).max(128),
  displayName: z.string().min(2).max(80),
  role: userRoleSchema,
  patientProfile: patientProfileSchema.optional(),
  professionalDetails: professionalDetailsSchema.optional(),
});

const adminUpdateSchema = z.object({
  displayName: z.string().min(2).max(80).optional(),
  role: userRoleSchema.optional(),
  patientProfile: patientProfileSchema.optional(),
  professionalDetails: professionalDetailsSchema.optional(),
});

const assessmentIds = new Set<string>(CLINICAL_ASSESSMENT_DEFS.map((d) => d.id));

const chatSchema = z.object({
  message: z.string().min(2).max(2000),
  history: z
    .array(
      z.object({
        sender: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      }),
    )
    .max(12)
    .optional(),
  userRole: z.string().max(40).optional(),
});

const fitnessRecommendSchema = z.object({
  goal: z.enum(['weight_management', 'strength', 'cardio', 'mobility', 'stress_relief']),
  fitnessLevel: z.enum(['beginner', 'intermediate', 'advanced']),
  equipment: z.enum(['none', 'minimal', 'gym']),
  medicalConditions: z.string().max(400).optional(),
  injuries: z.string().max(400).optional(),
  mobilityRestrictions: z.string().max(400).optional(),
  minutesPerSession: z.number().min(5).max(180).default(25),
  daysPerWeek: z.number().min(1).max(7).default(4),
});

const saveExerciseSchema = z.object({
  name: z.string().min(2).max(160),
  goal: z.string().min(2).max(60),
  fitnessLevel: z.string().min(2).max(40),
  intensity: z.string().min(2).max(80),
  duration: z.string().min(2).max(80),
  frequency: z.string().min(2).max(80),
  instructions: z.string().min(5).max(1200),
  precautions: z.string().min(2).max(800),
  recoveryGuidance: z.string().min(2).max(600),
  equipment: z.string().min(1).max(120),
});

const nutritionGenerateSchema = z.object({
  sex: z.enum(['female', 'male']),
  age: z.number().min(18).max(100),
  heightCm: z.number().min(120).max(230),
  weightKg: z.number().min(30).max(220),
  activityLevel: z.enum(['sedentary', 'light', 'moderate', 'active']),
  regionStyle: z.enum(['indian_mixed', 'south_indian', 'north_indian']),
  preference: z.enum(['vegetarian', 'eggetarian', 'non_vegetarian', 'vegan']),
  goal: z.enum(['maintain', 'healthy_weight_loss', 'muscle_support', 'metabolic_balance']),
  allergies: z.string().max(300).optional(),
  healthConditions: z.string().max(400).optional(),
});

const saveDietPlanSchema = z.object({
  title: z.string().min(2).max(160),
  regionStyle: z.string().min(2).max(60),
  preference: z.string().min(2).max(60),
  goal: z.string().min(2).max(60),
  estimatedCalories: z.number().min(1000).max(5000),
  proteinG: z.number().min(10).max(400),
  carbsG: z.number().min(10).max(800),
  fatG: z.number().min(10).max(300),
  fiberG: z.number().min(0).max(120),
  meals: z.array(
    z.object({
      mealTime: z.string().max(40),
      title: z.string().max(160),
      items: z.array(z.string().max(240)).max(10),
      estimatedKcal: z.number().min(0).max(3000),
      proteinG: z.number().min(0).max(200),
    }),
  ),
  notes: z.array(z.string().max(400)).max(10),
  allergiesAvoided: z.string().max(300),
  conditionsConsidered: z.string().max(400),
});

const preventiveInputSchema = z.object({
  age: z.number().min(1).max(110),
  sex: z.enum(['female', 'male', 'intersex_or_other', 'unspecified']),
  country: z.enum(['IN', 'US', 'UK', 'GLOBAL']),
  existingConditions: z.string().max(400).optional(),
  familyHistory: z.string().max(400).optional(),
  smokingStatus: z.enum(['never', 'former', 'current']),
  packYears: z.number().min(0).max(150).optional(),
  previousScreenings: z.string().max(500).optional(),
  riskFactors: z.string().max(400).optional(),
});

const analyticsClientEventSchema = z.object({
  eventType: z.enum([
    'page_view',
    'homepage_visit',
    'login_page_visit',
    'dashboard_visit',
    'module_visit',
    'history_visit',
    'doctor_discovery',
  ]),
  page: z.string().min(1).max(120),
  module: z.string().min(1).max(60).optional(),
  visitorId: z.string().min(6).max(128).optional(),
  sessionId: z.string().min(4).max(64).optional(),
});

const createConsultationSchema = z.object({
  doctorUid: z.string().min(3).max(80),
  reason: z.string().trim().min(5).max(600),
  consentGranted: z.boolean(),
  sharedScopes: z.array(sharedScopeSchema).default(['profile', 'assessments', 'preventive']),
});

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const extractClientIp = (req: express.Request): string => {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim().length > 0) {
      return fwd.split(',')[0].trim();
    }
    return req.ip || req.socket.remoteAddress || 'unknown';
  };

  // Auth status
  app.get('/api/auth/status', (_req, res) => {
    res.json(getAuthStatus());
  });

  // One-time initial administrator setup when no ADMIN account exists yet
  app.post('/api/auth/setup-admin', (req, res) => {
    if (hasAnyAdminRecord()) {
      appendAuditLog({
        actorUid: 'anonymous',
        actorEmail: typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : 'unknown',
        actorRole: 'UNKNOWN',
        action: 'ADMIN_INITIAL_SETUP_BLOCKED',
        module: 'Security',
        details: 'Blocked duplicate attempt to run initial administrator setup.',
      });
      res.status(409).json({ error: 'An administrator account has already been initialized. Please sign in.' });
      return;
    }
    const parsed = setupAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          'Provide your full name, a valid email address, a username (3–32 letters, numbers, dots, underscores, or hyphens), and matching passwords (minimum 8 characters).',
      });
      return;
    }
    const result = setupInitialAdminAccount(parsed.data);
    if (!result.ok || !result.account) {
      res.status(result.status ?? 409).json({ error: result.error || 'Administrator setup could not be completed.' });
      return;
    }
    const token = signSessionToken(result.account);
    res.status(201).json({
      ok: true,
      token,
      user: result.user,
      message: 'Initial administrator account created successfully.',
    });
  });

  // Public registration (USER or HEALTHCARE_PROFESSIONAL only; ADMIN strictly rejected by schema)
  app.post('/api/auth/register', (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required registration fields (password min 8 characters).' });
      return;
    }
    const result = registerAccount(parsed.data);
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }
    recordAnalyticsEvent({
      eventType:
        parsed.data.requestedRole === 'HEALTHCARE_PROFESSIONAL'
          ? 'professional_registered'
          : 'patient_registered',
      module: 'Authentication',
      page: parsed.data.requestedRole === 'HEALTHCARE_PROFESSIONAL' ? '/login/professional' : '/login/user',
      roleOverride: parsed.data.requestedRole,
      userAgent: req.headers['user-agent'] ?? null,
      visitorId: typeof req.headers['x-visitor-id'] === 'string' ? req.headers['x-visitor-id'] : undefined,
      status: 'success',
    });
    res.status(201).json({ ok: true, user: result.user, message: result.message });
  });

  // Sign in (server enforces role, status, and portal isolation)
  app.post('/api/auth/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address and password.' });
      return;
    }
    const result = authenticateUser({
      email: parsed.data.email,
      password: parsed.data.password,
      expectedRole: parsed.data.expectedRole as UserRole | undefined,
    });
    if (!result.ok || !result.account) {
      recordAnalyticsEvent({
        eventType: 'login_failed',
        module: 'Authentication',
        page: parsed.data.expectedRole ? `/login/${parsed.data.expectedRole.toLowerCase()}` : '/login',
        userAgent: req.headers['user-agent'] ?? null,
        visitorId: typeof req.headers['x-visitor-id'] === 'string' ? req.headers['x-visitor-id'] : undefined,
        status: 'failure',
      });
      res.status(401).json({ error: result.error ?? 'Authentication failed.' });
      return;
    }
    const token = signSessionToken(result.account);
    recordAnalyticsEvent({
      eventType: 'login_success',
      module: 'Authentication',
      page: `/dashboard/${result.account.role === 'HEALTHCARE_PROFESSIONAL' ? 'professional' : result.account.role.toLowerCase()}`,
      session: {
        jti: 'login',
        uid: result.account.uid,
        email: result.account.email,
        displayName: result.account.displayName,
        role: result.account.role,
        exp: Date.now() + 1000,
      },
      userAgent: req.headers['user-agent'] ?? null,
      visitorId: typeof req.headers['x-visitor-id'] === 'string' ? req.headers['x-visitor-id'] : undefined,
      sessionId: typeof req.headers['x-session-id'] === 'string' ? req.headers['x-session-id'] : undefined,
      status: 'success',
    });
    res.json({ token, user: toSafeUser(result.account) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const session = extractSessionFromReq(req);
    if (session) {
      recordAnalyticsEvent({
        eventType: 'logout',
        module: 'Authentication',
        session,
        userAgent: req.headers['user-agent'] ?? null,
        status: 'success',
      });
    }
    revokeSessionToken(req);
    res.json({ ok: true });
  });

  // Email-verified self-service password recovery (USER & HEALTHCARE_PROFESSIONAL only; never exposes secrets)
  app.post('/api/auth/forgot-password', async (req, res) => {
    const parsed = forgotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const result = await requestPasswordReset(parsed.data.email, extractClientIp(req));
    res.status(result.status).json({
      ok: result.ok,
      emailDeliveryConfigured: result.emailDeliveryConfigured,
      ...(result.expiresInMinutes ? { expiresInMinutes: result.expiresInMinutes } : {}),
      ...(result.message ? { message: result.message } : {}),
      ...(result.error ? { error: result.error } : {}),
    });
  });

  app.post('/api/auth/verify-reset-code', (req, res) => {
    const parsed = verifyResetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide your email and verification code or valid reset link token.' });
      return;
    }
    const result = verifyPasswordResetChallenge({
      ...parsed.data,
      clientIp: extractClientIp(req),
    });
    if (!result.ok) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }
    res.json({
      ok: true,
      verified: true,
      email: result.email,
      expiresAt: result.expiresAt,
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const parsed = resetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please provide your email verification code (or link token) and a valid new password (min 8 characters).',
      });
      return;
    }
    const result = completePasswordReset({
      ...parsed.data,
      clientIp: extractClientIp(req),
    });
    if (!result.ok) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }
    res.json({
      ok: true,
      message: 'Password updated successfully. All previous sessions have been signed out; please sign in with your new password.',
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const session = extractSessionFromReq(req);
    if (!session) {
      res.status(401).json({ error: 'No active session.' });
      return;
    }
    const acc = getAccountByUid(session.uid);
    if (!acc) {
      res.status(401).json({ error: 'Account no longer exists.' });
      return;
    }
    res.json({ user: toSafeUser(acc) });
  });

  // Profile management (available to any active signed-in user)
  app.get('/api/profile', requireAuth, (req: AuthedReq, res) => {
    const acc = req.session ? getAccountByUid(req.session.uid) : undefined;
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user: toSafeUser(acc) });
  });

  app.put('/api/profile', requireAuth, (req: AuthedReq, res) => {
    if (!req.session) return;
    const patchSchema = z.object({
      displayName: z.string().min(2).max(80).optional(),
      patientProfile: patientProfileSchema.optional(),
      professionalDetails: professionalDetailsSchema.optional(),
    });
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile details.' });
      return;
    }
    const result = updateOwnProfile(req.session.uid, parsed.data);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    recordAnalyticsEvent({
      eventType: 'profile_update',
      module: 'Profile',
      page: '/modules/profile',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      status: 'success',
    });
    res.json({ user: result.user });
  });

  // Health history & permission-filtered wellness summary
  app.get('/api/history', requirePermission('history_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    res.json({ items: getHealthHistoryForUser(req.session.uid) });
  });

  app.get('/api/wellness', requireAuth, (req: AuthedReq, res) => {
    if (!req.session) return;
    res.json(getUserWellnessState(req.session.uid));
  });

  // ---------------------------------------------------------------------------
  // PRIVACY-PRESERVING ANALYTICS EVENT INGESTION (No PII, no clinical content)
  // ---------------------------------------------------------------------------
  app.post('/api/analytics/event', (req, res) => {
    const parsed = analyticsClientEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid analytics event payload.' });
      return;
    }
    const session = extractSessionFromReq(req);
    const cleanPage = parsed.data.page.startsWith('/') ? parsed.data.page.split('?')[0] : '/';
    const countryHeader =
      typeof req.headers['cf-ipcountry'] === 'string'
        ? req.headers['cf-ipcountry']
        : typeof req.headers['x-country-code'] === 'string'
          ? req.headers['x-country-code']
          : undefined;
    const ev = recordAnalyticsEvent({
      eventType: parsed.data.eventType as AnalyticsEventType,
      page: cleanPage,
      module: parsed.data.module,
      session,
      visitorId: parsed.data.visitorId,
      sessionId: parsed.data.sessionId,
      userAgent: req.headers['user-agent'] ?? null,
      countryCode: countryHeader,
      status: 'success',
    });
    res.status(202).json({ ok: true, id: ev.id });
  });

  // ---------------------------------------------------------------------------
  // STRICT ANALYTICS RBAC + MODULE PERMISSION (ADMIN & AUTHORIZED PROFESSIONAL ONLY)
  // ---------------------------------------------------------------------------
  app.get(
    '/api/analytics',
    requireRole(['ADMIN', 'HEALTHCARE_PROFESSIONAL']),
    requirePermission('analytics_access'),
    (req: AuthedReq, res) => {
      if (!req.session) return;
      const rawRange = typeof req.query.range === 'string' ? req.query.range : '30d';
      const range: AnalyticsRangeKey =
        rawRange === 'today' || rawRange === '7d' || rawRange === '30d' || rawRange === '90d' || rawRange === 'custom'
          ? rawRange
          : '30d';
      res.json(
        getAnalyticsForRole(req.session, {
          range,
          start: typeof req.query.start === 'string' ? req.query.start : undefined,
          end: typeof req.query.end === 'string' ? req.query.end : undefined,
          role: typeof req.query.role === 'string' ? req.query.role : undefined,
          module: typeof req.query.module === 'string' ? req.query.module : undefined,
        }),
      );
    },
  );

  app.get(
    '/api/analytics/live',
    requireRole(['ADMIN', 'HEALTHCARE_PROFESSIONAL']),
    requirePermission('analytics_access'),
    (req: AuthedReq, res) => {
      if (!req.session) return;
      const limit = Number(req.query.limit) || 40;
      res.json({
        events: getRecentAnalyticsFeed(req.session, limit),
        serverTime: new Date().toISOString(),
      });
    },
  );

  app.get('/api/analytics/module/:moduleName', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    const rawRange = typeof req.query.range === 'string' ? req.query.range : '30d';
    const range: AnalyticsRangeKey =
      rawRange === 'today' || rawRange === '7d' || rawRange === '30d' || rawRange === '90d' || rawRange === 'custom'
        ? rawRange
        : '30d';
    const moduleName = decodeURIComponent(String(req.params.moduleName)).slice(0, 60);
    res.json(
      getModuleDrilldownAnalytics(moduleName, {
        range,
        start: typeof req.query.start === 'string' ? req.query.start : undefined,
        end: typeof req.query.end === 'string' ? req.query.end : undefined,
      }),
    );
  });

  // ---------------------------------------------------------------------------
  // WORLDWIDE HEALTHCARE INTELLIGENCE (ADMIN-ONLY, LIVE WORLD BANK + WHO GHO)
  // ---------------------------------------------------------------------------
  app.get('/api/analytics/global', requireRole(['ADMIN']), async (_req, res) => {
    const result = await loadGlobalHealthIntelligence({
      cached: getGlobalHealthCache(),
      onCacheUpdate: (next) => setGlobalHealthCache(next),
    });
    res.json(result);
  });

  app.post('/api/analytics/global/refresh', requireRole(['ADMIN']), async (_req, res) => {
    const result = await loadGlobalHealthIntelligence({
      cached: getGlobalHealthCache(),
      forceRefresh: true,
      onCacheUpdate: (next) => setGlobalHealthCache(next),
    });
    res.json(result);
  });

  app.get('/api/analytics/global/trends', requireRole(['ADMIN']), async (req, res) => {
    const indicator = typeof req.query.indicator === 'string' ? req.query.indicator : 'SP.DYN.LE00.IN';
    const rawCountries = typeof req.query.countries === 'string' ? req.query.countries : 'WLD,IND,USA,GBR,CHN,BRA';
    const countryCodes = rawCountries.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
    const trends = await fetchGlobalIndicatorTrends(indicator, countryCodes);
    res.json(trends);
  });

  app.get(
    '/api/health-feeds',
    requireRole(['ADMIN', 'HEALTHCARE_PROFESSIONAL']),
    requirePermission('analytics_access'),
    async (_req, res) => {
      const payload = await getPublicHealthFeeds();
      res.json(payload);
    },
  );

  // ---------------------------------------------------------------------------
  // PREVENTIVE HEALTHCARE & SCREENING PLANNER ('preventive_access')
  // ---------------------------------------------------------------------------
  app.post('/api/preventive/generate', requirePermission('preventive_access'), (req: AuthedReq, res) => {
    const parsed = preventiveInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid age (1–110), country guideline, and smoking status.' });
      return;
    }
    const plan = generatePreventiveCarePlan(parsed.data as PreventivePlanInput);
    recordAnalyticsEvent({
      eventType: 'preventive_generate',
      module: 'Preventive Healthcare',
      page: '/modules/preventive',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      visitorId: typeof req.headers['x-visitor-id'] === 'string' ? req.headers['x-visitor-id'] : undefined,
      status: 'success',
    });
    res.json({ plan });
  });

  app.get('/api/preventive/saved', requirePermission('preventive_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    res.json({ items: listPreventivePlansForUser(req.session.uid) });
  });

  app.post('/api/preventive/saved', requirePermission('preventive_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const parsed = preventiveInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete the required preventive plan fields.' });
      return;
    }
    const plan = generatePreventiveCarePlan(parsed.data as PreventivePlanInput);
    const item = savePreventivePlan(req.session.uid, parsed.data as PreventivePlanInput, plan);
    recordAnalyticsEvent({
      eventType: 'preventive_save',
      module: 'Preventive Healthcare',
      page: '/modules/preventive',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      status: 'success',
    });
    res.status(201).json({ item, items: listPreventivePlansForUser(req.session.uid) });
  });

  app.put('/api/preventive/saved/:id', requirePermission('preventive_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const parsed = preventiveInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid preventive plan details.' });
      return;
    }
    const plan = generatePreventiveCarePlan(parsed.data as PreventivePlanInput);
    const updated = updatePreventivePlan(req.session.uid, String(req.params.id), parsed.data as PreventivePlanInput, plan);
    if (!updated) {
      res.status(404).json({ error: 'Saved preventive plan not found.' });
      return;
    }
    res.json({ item: updated, items: listPreventivePlansForUser(req.session.uid) });
  });

  app.delete('/api/preventive/saved/:id', requirePermission('preventive_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const ok = deletePreventivePlan(req.session.uid, String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Saved preventive plan not found.' });
      return;
    }
    res.json({ ok: true, items: listPreventivePlansForUser(req.session.uid) });
  });

  app.get('/api/consultations/:id/preventive', requirePermission('consultations_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const result = getAuthorizedPreventivePlansForConsultation(req.session, String(req.params.id));
    if (!result.ok) {
      res.status(result.status ?? 403).json({ error: result.error });
      return;
    }
    res.json({ plans: result.plans });
  });

  app.post('/api/consultations/:id/preventive/:planId/notes', requirePermission('consultations_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const parsed = z.object({ note: z.string().trim().min(3).max(1200) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Note must be between 3 and 1200 characters.' });
      return;
    }
    const result = addProfessionalNoteToPreventivePlan(
      req.session,
      String(req.params.id),
      String(req.params.planId),
      parsed.data.note,
    );
    if (!result.ok) {
      res.status(result.status ?? 403).json({ error: result.error });
      return;
    }
    res.status(201).json({ plan: result.plan });
  });

  // ---------------------------------------------------------------------------
  // 13 Evidence-Based Rule-Based Health Risk Assessments ('risk_assessment')
  // ---------------------------------------------------------------------------
  app.get('/api/assessments/definitions', requirePermission('risk_assessment'), (_req, res) => {
    res.json({ definitions: CLINICAL_ASSESSMENT_DEFS });
  });

  app.get('/api/assessments', requirePermission('risk_assessment'), (req: AuthedReq, res) => {
    if (!req.session) return;
    res.json({ items: listAssessmentsForUser(req.session.uid) });
  });

  app.post('/api/assessments/run', requirePermission('risk_assessment'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const schema = z.object({
      assessmentId: z.string().min(2).max(60),
      inputs: z.record(z.string(), z.union([z.number(), z.boolean(), z.string()])).default({}),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !assessmentIds.has(parsed.data.assessmentId)) {
      res.status(400).json({ error: 'Unknown assessment identifier or invalid inputs.' });
      return;
    }

    const result = runClinicalAssessment(
      parsed.data.assessmentId as ClinicalAssessmentId,
      parsed.data.inputs,
    );

    const savedRecord = saveAssessmentRecord(req.session.uid, {
      assessmentId: result.assessmentId,
      title: result.title,
      category: result.category,
      scoreLabel: result.scoreLabel,
      riskBand: result.riskBand,
      methodology: result.methodology,
      summary: result.summary,
      contributingFactors: result.contributingFactors.map((f) => ({
        factor: f.factor,
        detail: f.detail,
        impact: f.impact,
      })),
      recommendations: result.recommendations,
      monitoringGuidance: result.monitoringGuidance,
      escalationAdvice: result.escalationAdvice,
      inputsSummary: parsed.data.inputs,
    });

    recordAnalyticsEvent({
      eventType: 'risk_assessment_run',
      module: 'Health Risk Assessments',
      page: '/modules/risk',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      visitorId: typeof req.headers['x-visitor-id'] === 'string' ? req.headers['x-visitor-id'] : undefined,
      status: 'success',
    });

    const mlSupplement = evaluateActiveMlModelForAssessment(
      parsed.data.assessmentId,
      parsed.data.inputs,
    );

    res.json({
      available: true,
      result,
      savedRecord,
      mlSupplement,
    });
  });

  app.get('/api/assessments/capabilities', requirePermission('risk_assessment'), (_req, res) => {
    const activeModels = listTrainedModels().filter((m) => m.active && m.validated);
    const activeByAssessment: Record<
      string,
      {
        modelId: string;
        modelName: string;
        algorithm: MlAlgorithm;
        version: string;
        datasetName: string;
        testRocAuc: number | null;
        testAccuracy: number;
      }
    > = {};
    for (const m of activeModels) {
      for (const aId of m.linkedAssessmentIds) {
        if (!activeByAssessment[aId]) {
          activeByAssessment[aId] = {
            modelId: m.id,
            modelName: m.name,
            algorithm: m.algorithm,
            version: m.version,
            datasetName: m.datasetName,
            testRocAuc: m.metrics.test.rocAuc,
            testAccuracy: m.metrics.test.accuracy,
          };
        }
      }
    }
    res.json({ activeByAssessment });
  });

  const handleLegacyRisk = (id: ClinicalAssessmentId) => (req: AuthedReq, res: express.Response) => {
    if (!req.session) return;
    const inputs = typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const result = runClinicalAssessment(id, inputs);
    saveAssessmentRecord(req.session.uid, {
      assessmentId: result.assessmentId,
      title: result.title,
      category: result.category,
      scoreLabel: result.scoreLabel,
      riskBand: result.riskBand,
      methodology: result.methodology,
      summary: result.summary,
      contributingFactors: result.contributingFactors.map((f) => ({
        factor: f.factor,
        detail: f.detail,
        impact: f.impact,
      })),
      recommendations: result.recommendations,
      monitoringGuidance: result.monitoringGuidance,
      escalationAdvice: result.escalationAdvice,
      inputsSummary: Object.fromEntries(
        Object.entries(inputs).filter(([, v]) => ['string', 'number', 'boolean'].includes(typeof v)) as [
          string,
          string | number | boolean,
        ][],
      ),
    });
    res.json({ available: true, result, prediction: result });
  };

  app.post('/api/risk/heart', requirePermission('risk_assessment'), handleLegacyRisk('heart_disease'));
  app.post('/api/risk/diabetes', requirePermission('risk_assessment'), handleLegacyRisk('type2_diabetes'));
  app.post('/api/risk/hypertension', requirePermission('risk_assessment'), handleLegacyRisk('hypertension'));
  app.post('/api/risk/respiratory', requirePermission('risk_assessment'), handleLegacyRisk('respiratory_health'));
  app.post('/api/risk/vitality', requirePermission('risk_assessment'), handleLegacyRisk('sleep_wellness'));

  // ---------------------------------------------------------------------------
  // AI Medical Information Assistant ('assistant_access')
  // ---------------------------------------------------------------------------
  app.post('/api/assistant/chat', requirePermission('assistant_access'), async (req: AuthedReq, res) => {
    if (!req.session) return;
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid question (2–2000 characters).' });
      return;
    }
    try {
      const result = await runMedicalInfoAssistant({
        ...parsed.data,
        userRole: req.session.role,
      });
      recordAnalyticsEvent({
        eventType: 'assistant_query',
        module: 'Clinical Reference Assistant',
        page: '/modules/assistant',
        session: req.session,
        userAgent: req.headers['user-agent'] ?? null,
        visitorId: typeof req.headers['x-visitor-id'] === 'string' ? req.headers['x-visitor-id'] : undefined,
        status: result.fallbackUsed ? 'failure' : 'success',
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Assistant service is temporarily unavailable.';
      res.status(502).json({ error: msg });
    }
  });

  // ---------------------------------------------------------------------------
  // Personalized Fitness Recommendations & Patient-Private Saved Exercises ('wellness_access')
  // ---------------------------------------------------------------------------
  app.post('/api/fitness/recommend', requirePermission('wellness_access'), (req: AuthedReq, res) => {
    const parsed = fitnessRecommendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid fitness recommendation preferences.' });
      return;
    }
    const plan = generatePersonalizedExercisePlan(parsed.data);
    recordAnalyticsEvent({
      eventType: 'fitness_generate',
      module: 'Personalized Fitness',
      page: '/modules/fitness',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      status: 'success',
    });
    res.json({ plan });
  });

  app.get('/api/fitness/saved', requirePermission('wellness_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    res.json({ items: listSavedExercises(req.session.uid) });
  });

  app.post('/api/fitness/saved', requirePermission('wellness_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const parsed = saveExerciseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid exercise entry.' });
      return;
    }
    const item = saveExerciseItem(req.session.uid, parsed.data);
    recordAnalyticsEvent({
      eventType: 'fitness_save',
      module: 'Personalized Fitness',
      page: '/modules/fitness',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      status: 'success',
    });
    res.status(201).json({ item, items: listSavedExercises(req.session.uid) });
  });

  app.delete('/api/fitness/saved/:id', requirePermission('wellness_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const ok = deleteSavedExercise(req.session.uid, String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Saved exercise not found.' });
      return;
    }
    res.json({ ok: true, items: listSavedExercises(req.session.uid) });
  });

  // ---------------------------------------------------------------------------
  // Personalized Indian / South Indian / North Indian Nutrition Plans ('wellness_access')
  // ---------------------------------------------------------------------------
  app.post('/api/nutrition/generate', requirePermission('wellness_access'), (req: AuthedReq, res) => {
    const parsed = nutritionGenerateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid nutrition plan parameters.' });
      return;
    }
    const plan = generatePersonalizedDietPlan(parsed.data);
    recordAnalyticsEvent({
      eventType: 'nutrition_generate',
      module: 'Personalized Nutrition',
      page: '/modules/nutrition',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      status: 'success',
    });
    res.json({ plan });
  });

  app.get('/api/nutrition/saved', requirePermission('wellness_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    res.json({ items: listSavedDietPlans(req.session.uid) });
  });

  app.post('/api/nutrition/saved', requirePermission('wellness_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const parsed = saveDietPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid dietary plan payload.' });
      return;
    }
    const item = saveDietPlan(req.session.uid, parsed.data);
    recordAnalyticsEvent({
      eventType: 'nutrition_save',
      module: 'Personalized Nutrition',
      page: '/modules/nutrition',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      status: 'success',
    });
    res.status(201).json({ item, items: listSavedDietPlans(req.session.uid) });
  });

  app.delete('/api/nutrition/saved/:id', requirePermission('wellness_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const ok = deleteSavedDietPlan(req.session.uid, String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Saved dietary plan not found.' });
      return;
    }
    res.json({ ok: true, items: listSavedDietPlans(req.session.uid) });
  });

  // ---------------------------------------------------------------------------
  // Real Patient-to-Doctor Consultations & Messaging ('consultations_access' + participant isolation)
  // ---------------------------------------------------------------------------
  app.get('/api/consultations/professionals', requirePermission('consultations_access'), (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json({ professionals: listApprovedProfessionals(q) });
  });

  app.get('/api/consultations', requirePermission('consultations_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    if (req.session.role === 'ADMIN') {
      res.status(403).json({
        error: 'Administrators view governance metadata at /api/admin/consultations, not private clinical conversations.',
      });
      return;
    }
    res.json({ consultations: listConsultationsForUser(req.session) });
  });

  app.post('/api/consultations', requirePermission('consultations_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const parsed = createConsultationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select a professional, describe your reason (min 5 chars), and grant consent.' });
      return;
    }
    const result = createConsultationRequest({
      patient: req.session,
      doctorUid: parsed.data.doctorUid,
      reason: parsed.data.reason,
      consentGranted: parsed.data.consentGranted,
      sharedScopes: parsed.data.sharedScopes as SharedDataScope[],
    });
    if (!result.ok) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }
    recordAnalyticsEvent({
      eventType: 'consultation_request',
      module: 'Consultations & Chat',
      page: '/modules/chat',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      status: 'success',
    });
    res.status(201).json({ consultation: result.consultation });
  });

  app.get('/api/consultations/:id', requirePermission('consultations_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const result = getConsultationForViewer(req.session, String(req.params.id));
    if (!result.ok) {
      res.status(result.status ?? 403).json({ error: result.error });
      return;
    }
    res.json({ consultation: result.consultation, messages: result.messages });
  });

  app.post('/api/consultations/:id/accept', requirePermission('consultations_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const result = updateConsultationStatus(req.session, String(req.params.id), 'accept');
    if (!result.ok) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }
    recordAnalyticsEvent({
      eventType: 'consultation_accept',
      module: 'Consultations & Chat',
      page: '/modules/chat',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      status: 'success',
    });
    res.json({ consultation: result.consultation });
  });

  app.post('/api/consultations/:id/decline', requirePermission('consultations_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const result = updateConsultationStatus(req.session, String(req.params.id), 'decline', reason);
    if (!result.ok) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }
    recordAnalyticsEvent({
      eventType: 'consultation_decline',
      module: 'Consultations & Chat',
      page: '/modules/chat',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      status: 'success',
    });
    res.json({ consultation: result.consultation });
  });

  app.post('/api/consultations/:id/close', requirePermission('consultations_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const result = updateConsultationStatus(req.session, String(req.params.id), 'close');
    if (!result.ok) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }
    recordAnalyticsEvent({
      eventType: 'consultation_close',
      module: 'Consultations & Chat',
      page: '/modules/chat',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      status: 'success',
    });
    res.json({ consultation: result.consultation });
  });

  app.post('/api/consultations/:id/messages', requirePermission('consultations_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const parsed = z.object({ body: z.string().trim().min(1).max(2000) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Message must be between 1 and 2000 characters.' });
      return;
    }
    const result = addConsultationMessage(req.session, String(req.params.id), parsed.data.body);
    if (!result.ok) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }
    recordAnalyticsEvent({
      eventType: 'consultation_message',
      module: 'Consultations & Chat',
      page: '/modules/chat',
      session: req.session,
      userAgent: req.headers['user-agent'] ?? null,
      status: 'success',
    });
    res.status(201).json({ message: result.message });
  });

  app.post('/api/consultations/:id/read', requirePermission('consultations_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const ok = markConsultationRead(req.session, String(req.params.id));
    if (!ok) {
      res.status(403).json({ error: 'Cannot update read status for this consultation.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/consultations/:id/shared-records', requirePermission('consultations_access'), (req: AuthedReq, res) => {
    if (!req.session) return;
    const result = getSharedRecordsForDoctor(req.session, String(req.params.id));
    if (!result.ok) {
      res.status(result.status ?? 403).json({ error: result.error });
      return;
    }
    res.json({ records: result.records });
  });

  // ---------------------------------------------------------------------------
  // ADMINISTRATOR-ONLY USER, APPROVAL, PERMISSION, RECOVERY, AUDIT, GOVERNANCE & DATASET ROUTES
  // ---------------------------------------------------------------------------
  app.get('/api/admin/users', requireRole(['ADMIN']), (_req, res) => {
    res.json({ users: listAllUsers() });
  });

  app.post('/api/admin/users', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    const parsed = adminCreateSchema.safeParse(req.body);
    if (!parsed.success || !req.session) {
      res.status(400).json({ error: 'Invalid user details (password min 8 characters).' });
      return;
    }
    const result = adminCreateUser(req.session, parsed.data);
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }
    res.status(201).json({ user: result.user });
  });

  app.patch('/api/admin/users/:uid', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    const parsed = adminUpdateSchema.safeParse(req.body);
    if (!parsed.success || !req.session) {
      res.status(400).json({ error: 'Invalid user update payload.' });
      return;
    }
    const result = adminUpdateUser(req.session, String(req.params.uid), parsed.data);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ user: result.user });
  });

  app.delete('/api/admin/users/:uid', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    if (!req.session) return;
    const result = adminDeleteUser(req.session, String(req.params.uid));
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/users/:uid/suspend', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    if (!req.session) return;
    const result = adminSetAccountStatus(req.session, String(req.params.uid), 'suspended');
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ user: result.user });
  });

  app.post('/api/admin/users/:uid/restore', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    if (!req.session) return;
    const result = adminSetAccountStatus(req.session, String(req.params.uid), 'active');
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ user: result.user });
  });

  app.post('/api/admin/users/:uid/approve', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    if (!req.session) return;
    const result = adminSetAccountStatus(req.session, String(req.params.uid), 'active');
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ user: result.user });
  });

  app.post('/api/admin/users/:uid/reject', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    if (!req.session) return;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const result = adminSetAccountStatus(req.session, String(req.params.uid), 'rejected', reason);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ user: result.user });
  });

  app.post('/api/admin/users/:uid/permissions', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    if (!req.session) return;
    const parsed = z.object({ permission: permissionSchema, grant: z.boolean() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid permission payload.' });
      return;
    }
    const result = adminTogglePermission(
      req.session,
      String(req.params.uid),
      parsed.data.permission as PermissionKey,
      parsed.data.grant,
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ user: result.user });
  });

  app.get('/api/admin/storage/status', requireRole(['ADMIN']), (_req, res) => {
    const health = inspectStoreHealth();
    res.json({
      persistence: getStoragePersistenceStatus(),
      localStore: {
        exists: health.exists,
        valid: health.valid,
        bytes: health.bytes,
        sha256: health.sha256,
        counts: health.counts,
      },
    });
  });

  app.get('/api/admin/audit-logs', requireRole(['ADMIN']), (req, res) => {
    const result = getAuditLogsFiltered({
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      role: typeof req.query.role === 'string' ? req.query.role : undefined,
      action: typeof req.query.action === 'string' ? req.query.action : undefined,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 25,
    });
    res.json(result);
  });

  app.get('/api/admin/consultations', requireRole(['ADMIN']), (_req, res) => {
    res.json({ consultations: listConsultationGovernanceMetadata() });
  });

  // ---------------------------------------------------------------------------
  // Administrator-Only ML Dataset Governance, Training & Model Registry
  // ---------------------------------------------------------------------------
  app.get('/api/admin/ml/overview', requireRole(['ADMIN']), async (_req, res) => {
    const status = await getMlServiceStatus();
    res.json({
      overview: status.overview,
      status,
      updatedAt: new Date().toISOString(),
    });
  });

  app.get('/api/admin/datasets', requireRole(['ADMIN']), (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const category =
      typeof req.query.category === 'string' &&
      ['Medical Imaging', 'Healthcare Risk Prediction', 'Healthcare Research', 'ALL'].includes(req.query.category)
        ? (req.query.category as DatasetCategory | 'ALL')
        : 'ALL';
    const access =
      typeof req.query.access === 'string' &&
      ['open_direct', 'registration_required', 'credentialed_dua', 'ALL'].includes(req.query.access)
        ? (req.query.access as DatasetAccessRequirement | 'ALL')
        : 'ALL';
    const stage = typeof req.query.stage === 'string' ? req.query.stage : 'ALL';
    const suitableOnly = req.query.suitableOnly === 'true';

    const datasets = listFilteredDatasets({ q, category, access, stage, suitableOnly });
    const overview = getMlOverviewSummary();
    const models = listTrainedModels();
    const jobs = listTrainingJobs();

    res.json({
      datasets,
      models,
      jobs,
      overview,
      updatedAt: new Date().toISOString(),
    });
  });

  app.post('/api/admin/datasets/:id/download', requireRole(['ADMIN']), async (req: AuthedReq, res) => {
    if (!req.session) return;
    const result = await downloadAndValidateDataset(String(req.params.id));
    if (!result.ok) {
      appendAuditLog({
        actorUid: req.session.uid,
        actorEmail: req.session.email,
        actorRole: req.session.role,
        action: 'ADMIN_DATASET_DOWNLOAD_REJECTED',
        module: 'ML Governance',
        details: `Dataset ${String(req.params.id)} download/validation blocked: ${result.error}`,
      });
      res.status(result.status).json({ error: result.error });
      return;
    }
    appendAuditLog({
      actorUid: req.session.uid,
      actorEmail: req.session.email,
      actorRole: req.session.role,
      action: 'ADMIN_DATASET_DOWNLOADED',
      module: 'ML Governance',
      details: `Downloaded & validated ${result.dataset.name} (${result.dataset.localEvidence?.parsedRows ?? 0} rows, SHA256 ${result.dataset.localEvidence?.sha256.slice(0, 12) ?? 'n/a'}).`,
    });
    res.json({ dataset: result.dataset, overview: getMlOverviewSummary() });
  });

  app.post('/api/admin/datasets/:id/import', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    if (!req.session) return;
    const schema = z.object({
      csvText: z.string().min(50).max(5 * 1024 * 1024),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide valid CSV text (50 bytes to 5 MB).' });
      return;
    }
    const result = importTabularDatasetCsv(String(req.params.id), parsed.data.csvText);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    appendAuditLog({
      actorUid: req.session.uid,
      actorEmail: req.session.email,
      actorRole: req.session.role,
      action: 'ADMIN_DATASET_IMPORTED',
      module: 'ML Governance',
      details: `Imported & validated CSV for ${result.dataset.name} (${result.dataset.localEvidence?.parsedRows ?? 0} rows).`,
    });
    res.json({ dataset: result.dataset, overview: getMlOverviewSummary() });
  });

  app.post('/api/admin/ml/train', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    if (!req.session) return;
    const schema = z.object({
      datasetId: z.string().min(2).max(100),
      algorithm: z.enum([
        'logistic_regression',
        'random_forest',
        'gradient_boosting',
        'cnn_densenet121',
        'cnn_efficientnet_b0',
      ]),
      hyperparameters: z
        .object({
          testFraction: z.number().min(0.1).max(0.3).optional(),
          valFraction: z.number().min(0.1).max(0.25).optional(),
          learningRate: z.number().min(0.001).max(1).optional(),
          epochs: z.number().int().min(40).max(500).optional(),
          l2Penalty: z.number().min(0).max(1).optional(),
          nEstimators: z.number().int().min(10).max(80).optional(),
          maxDepth: z.number().int().min(2).max(10).optional(),
          minSamplesLeaf: z.number().int().min(1).max(20).optional(),
          classWeighting: z.enum(['balanced', 'none']).optional(),
          seed: z.number().int().optional(),
        })
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid training job specification or hyperparameters.' });
      return;
    }

    const result = runTrainingJob(parsed.data);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    appendAuditLog({
      actorUid: req.session.uid,
      actorEmail: req.session.email,
      actorRole: req.session.role,
      action:
        result.job.status === 'completed'
          ? 'ADMIN_ML_TRAINING_COMPLETED'
          : result.job.status === 'blocked'
            ? 'ADMIN_ML_TRAINING_BLOCKED'
            : 'ADMIN_ML_TRAINING_FAILED',
      module: 'ML Governance',
      details: `${result.job.datasetName} (${result.job.algorithm}) -> ${result.job.status}${result.model ? ` (Test Acc ${(result.model.metrics.test.accuracy * 100).toFixed(1)}%, ROC-AUC ${result.model.metrics.test.rocAuc ?? 'n/a'})` : ''}.`,
    });

    res.status(result.job.status === 'completed' ? 201 : 200).json({
      job: result.job,
      model: result.model ?? null,
      overview: getMlOverviewSummary(),
    });
  });

  app.get('/api/admin/ml/jobs', requireRole(['ADMIN']), (_req, res) => {
    res.json({ jobs: listTrainingJobs() });
  });

  app.get('/api/admin/ml/models', requireRole(['ADMIN']), (_req, res) => {
    res.json({ models: listTrainedModels() });
  });

  app.post('/api/admin/ml/models/:id/activate', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    if (!req.session) return;
    const result = setTrainedModelActive(String(req.params.id), true);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    appendAuditLog({
      actorUid: req.session.uid,
      actorEmail: req.session.email,
      actorRole: req.session.role,
      action: 'ADMIN_ML_MODEL_ACTIVATED',
      module: 'ML Governance',
      details: `Activated validated checkpoint ${result.model.name} (${result.model.version}).`,
    });
    res.json({ model: result.model, overview: getMlOverviewSummary() });
  });

  app.post('/api/admin/ml/models/:id/deactivate', requireRole(['ADMIN']), (req: AuthedReq, res) => {
    if (!req.session) return;
    const result = setTrainedModelActive(String(req.params.id), false);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    appendAuditLog({
      actorUid: req.session.uid,
      actorEmail: req.session.email,
      actorRole: req.session.role,
      action: 'ADMIN_ML_MODEL_DEACTIVATED',
      module: 'ML Governance',
      details: `Deactivated checkpoint ${result.model.name} (${result.model.version}).`,
    });
    res.json({ model: result.model, overview: getMlOverviewSummary() });
  });

  app.get('/api/ml/status', requireRole(['ADMIN']), async (_req, res) => {
    const status = await getMlServiceStatus();
    res.json(status);
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}
