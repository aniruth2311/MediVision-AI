import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import type { AddressInfo } from 'node:net';

function runTsxSnippet(script: string, env: Record<string, string>): string {
  return execFileSync(
    process.execPath,
    ['--import', 'tsx', '--input-type=module', '-e', script],
    {
      cwd: process.cwd(),
      env: { ...process.env, ...env },
      encoding: 'utf8',
    },
  );
}

test('HTTP security hardening: password recovery, persistent revocation across restarts, and module permissions', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medivision-sec-test-'));
  const storePath = path.join(dir, 'store.json');
  const sessionSecret = 'test-persistent-secret-0123456789abcdef0123456789abcdef';

  const prevStore = process.env.MEDIVISION_STORE_PATH;
  const prevSecret = process.env.SESSION_SECRET;
  const prevPersist = process.env.MEDIVISION_DISABLE_DISK_PERSIST;

  process.env.MEDIVISION_STORE_PATH = storePath;
  process.env.SESSION_SECRET = sessionSecret;
  process.env.MEDIVISION_DISABLE_DISK_PERSIST = '0';

  const { createApiApp } = await import('./app.js');
  const app = createApiApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Setup initial admin + register patient & healthcare professional
    const setupRes = await fetch(`${baseUrl}/api/auth/setup-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Test Admin',
        email: 'admin@testclinic.org',
        username: 'test_admin',
        password: 'AdminPassword#2026',
        confirmPassword: 'AdminPassword#2026',
      }),
    });
    assert.equal(setupRes.status, 201);
    const adminBody = (await setupRes.json()) as { token: string; user: { uid: string } };
    const adminToken = adminBody.token;

    const regPatient = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Test Patient',
        email: 'patient@testclinic.org',
        password: 'PatientPassword#2026',
        requestedRole: 'USER',
      }),
    });
    assert.equal(regPatient.status, 201);
    const patientRegBody = (await regPatient.json()) as { user: { uid: string } };
    const patientUid = patientRegBody.user.uid;

    const regPro = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Dr. Test',
        email: 'doctor@testclinic.org',
        password: 'DoctorPassword#2026',
        requestedRole: 'HEALTHCARE_PROFESSIONAL',
        professionalDetails: {
          licenseNumber: 'MD-9090',
          specialty: 'Internal Medicine',
          institution: 'City Care',
        },
      }),
    });
    assert.equal(regPro.status, 201);
    const proRegBody = (await regPro.json()) as { user: { uid: string } };
    const proUid = proRegBody.user.uid;

    // Approve doctor via admin
    const approveRes = await fetch(`${baseUrl}/api/admin/users/${proUid}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(approveRes.status, 200);

    // Log in patient twice (Session 1 will be revoked via logout; Session 2 stays active across restart)
    const login1 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'patient@testclinic.org',
        password: 'PatientPassword#2026',
        expectedRole: 'USER',
      }),
    });
    const patientToken1 = ((await login1.json()) as { token: string }).token;

    const login2 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'patient@testclinic.org',
        password: 'PatientPassword#2026',
        expectedRole: 'USER',
      }),
    });
    const patientToken2 = ((await login2.json()) as { token: string }).token;

    const loginPro = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'doctor@testclinic.org',
        password: 'DoctorPassword#2026',
        expectedRole: 'HEALTHCARE_PROFESSIONAL',
      }),
    });
    const proToken = ((await loginPro.json()) as { token: string }).token;

    const { setCustomEmailSenderForTesting } = await import('./mailer.js');

    // -------------------------------------------------------------------------
    // A. Email-Verified Self-Service Password Recovery (USER & PRO only, no ADMIN)
    // -------------------------------------------------------------------------
    // 1. Unconfigured outbound email returns 503 with zero code/token leaked
    setCustomEmailSenderForTesting(null);
    const unconfiguredRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'patient@testclinic.org' }),
    });
    assert.equal(unconfiguredRes.status, 503);
    const unconfiguredBody = (await unconfiguredRes.json()) as Record<string, unknown>;
    assert.equal(unconfiguredBody.emailDeliveryConfigured, false);
    assert.equal('resetCode' in unconfiguredBody, false);
    assert.equal('recoveryCode' in unconfiguredBody, false);
    assert.equal('token' in unconfiguredBody, false);

    // 2. Removed admin-assisted recovery endpoint stays 404
    const removedAdminRecovery = await fetch(`${baseUrl}/api/admin/users/${patientUid}/recovery-code`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(removedAdminRecovery.status, 404);

    // 3. Configure mock mail transport and request reset for ADMIN -> anti-enumeration 200, ZERO emails sent
    const capturedEmails: { toEmail: string; code: string; resetUrl: string }[] = [];
    setCustomEmailSenderForTesting(async (payload) => {
      capturedEmails.push({ toEmail: payload.toEmail, code: payload.code, resetUrl: payload.resetUrl });
      return { ok: true };
    });

    const adminForgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@testclinic.org' }),
    });
    assert.equal(adminForgotRes.status, 200);
    assert.equal(capturedEmails.length, 0);

    // Unknown email -> anti-enumeration 200, ZERO emails sent
    const unknownForgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@testclinic.org' }),
    });
    assert.equal(unknownForgotRes.status, 200);
    assert.equal(capturedEmails.length, 0);

    // Valid USER email -> single-use code & link dispatched via mailer, response NEVER reveals secret
    const forgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'patient@testclinic.org' }),
    });
    assert.equal(forgotRes.status, 200);
    const forgotBody = (await forgotRes.json()) as Record<string, unknown>;
    assert.equal(forgotBody.emailDeliveryConfigured, true);
    assert.equal('resetCode' in forgotBody, false);
    assert.equal('recoveryCode' in forgotBody, false);
    assert.equal('token' in forgotBody, false);
    assert.equal(capturedEmails.length, 1);

    const { code: deliveredCode, resetUrl } = capturedEmails[0];
    assert.ok(deliveredCode.length >= 8);
    const parsedResetUrl = new URL(resetUrl);
    const deliveredToken = parsedResetUrl.searchParams.get('token');
    assert.ok(deliveredToken && deliveredToken.length >= 20);

    // Wrong code attempt fails and never grants access; verify valid code succeeds
    const badVerifyRes = await fetch(`${baseUrl}/api/auth/verify-reset-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'patient@testclinic.org', code: 'WRONG-9999' }),
    });
    assert.equal(badVerifyRes.status, 400);

    const goodVerifyRes = await fetch(`${baseUrl}/api/auth/verify-reset-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'patient@testclinic.org', code: deliveredCode }),
    });
    assert.equal(goodVerifyRes.status, 200);

    // Audit log must NEVER store plaintext code or reset link token
    const auditCheckRes = await fetch(`${baseUrl}/api/admin/audit-logs?limit=50`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const auditSerialized = JSON.stringify(await auditCheckRes.json());
    assert.equal(auditSerialized.includes(deliveredCode), false);
    assert.equal(auditSerialized.includes(deliveredToken), false);
    assert.equal(auditSerialized.includes('PASSWORD_RESET_EMAIL_SENT'), true);

    // Complete password reset using verified token/code
    const completeResetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: deliveredToken,
        newPassword: 'UpdatedPatient#2026',
        confirmPassword: 'UpdatedPatient#2026',
      }),
    });
    assert.equal(completeResetRes.status, 200);

    // Single-use token/code reuse is rejected
    const replayRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'patient@testclinic.org',
        code: deliveredCode,
        newPassword: 'AnotherPassword#2026',
      }),
    });
    assert.equal(replayRes.status, 400);

    // All previously active sessions BEFORE password reset are invalidated via sessionVersion bump
    const oldSessionCheck = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${patientToken2}` },
    });
    assert.equal(oldSessionCheck.status, 401);

    // Old password fails, new password succeeds
    const oldPwRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'patient@testclinic.org',
        password: 'PatientPassword#2026',
        expectedRole: 'USER',
      }),
    });
    assert.equal(oldPwRes.status, 401);

    // Sign in two fresh sessions with UpdatedPatient#2026 for section B & C checks
    const freshLogin1 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'patient@testclinic.org',
        password: 'UpdatedPatient#2026',
        expectedRole: 'USER',
      }),
    });
    assert.equal(freshLogin1.status, 200);
    const freshPatientToken1 = ((await freshLogin1.json()) as { token: string }).token;

    const freshLogin2 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'patient@testclinic.org',
        password: 'UpdatedPatient#2026',
        expectedRole: 'USER',
      }),
    });
    assert.equal(freshLogin2.status, 200);
    const freshPatientToken2 = ((await freshLogin2.json()) as { token: string }).token;

    // -------------------------------------------------------------------------
    // C. Server-Side Module Permissions Enforcement
    // -------------------------------------------------------------------------
    // Unauthenticated endpoints require authentication -> 401
    for (const [method, endpoint, payload] of [
      ['POST', '/api/preventive/generate', { age: 30, sex: 'male', country: 'IN', smokingStatus: 'never' }],
      ['POST', '/api/assessments/run', { assessmentId: 'heart_disease', inputs: {} }],
      ['POST', '/api/assistant/chat', { message: 'What is hypertension?' }],
      ['POST', '/api/fitness/recommend', { goal: 'cardio', fitnessLevel: 'beginner', equipment: 'none' }],
      ['POST', '/api/nutrition/generate', { sex: 'male', age: 30, heightCm: 170, weightKg: 70, activityLevel: 'light', regionStyle: 'indian_mixed', preference: 'vegetarian', goal: 'maintain' }],
      ['GET', '/api/history', undefined],
      ['GET', '/api/analytics', undefined],
      ['GET', '/api/health-feeds', undefined],
      ['GET', '/api/consultations', undefined],
    ] as const) {
      const r = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: payload ? { 'Content-Type': 'application/json' } : undefined,
        body: payload ? JSON.stringify(payload) : undefined,
      });
      assert.equal(r.status, 401, `Expected 401 for unauthenticated ${method} ${endpoint}`);
    }

    // Patient allowed initially on patient modules
    const prevAllowed = await fetch(`${baseUrl}/api/preventive/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${freshPatientToken2}` },
      body: JSON.stringify({ age: 32, sex: 'female', country: 'IN', smokingStatus: 'never' }),
    });
    assert.equal(prevAllowed.status, 200);

    // Patient denied analytics & health-feeds -> 403
    const patAnalytics = await fetch(`${baseUrl}/api/analytics`, {
      headers: { Authorization: `Bearer ${freshPatientToken2}` },
    });
    assert.equal(patAnalytics.status, 403);
    const patFeeds = await fetch(`${baseUrl}/api/health-feeds`, {
      headers: { Authorization: `Bearer ${freshPatientToken2}` },
    });
    assert.equal(patFeeds.status, 403);

    // Revoke preventive_access & wellness_access & risk_assessment & history_access & consultations_access on Patient
    for (const perm of [
      'preventive_access',
      'wellness_access',
      'risk_assessment',
      'history_access',
      'consultations_access',
    ]) {
      const revokePermRes = await fetch(`${baseUrl}/api/admin/users/${patientUid}/permissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ permission: perm, grant: false }),
      });
      assert.equal(revokePermRes.status, 200);
    }

    // Direct API bypass attempts for revoked modules must immediately return 403
    const checksAfterRevoke: [string, string, unknown][] = [
      ['POST', '/api/preventive/generate', { age: 32, sex: 'female', country: 'IN', smokingStatus: 'never' }],
      ['GET', '/api/preventive/saved', undefined],
      ['POST', '/api/fitness/recommend', { goal: 'cardio', fitnessLevel: 'beginner', equipment: 'none' }],
      ['POST', '/api/nutrition/generate', { sex: 'male', age: 30, heightCm: 170, weightKg: 70, activityLevel: 'light', regionStyle: 'indian_mixed', preference: 'vegetarian', goal: 'maintain' }],
      ['POST', '/api/assessments/run', { assessmentId: 'heart_disease', inputs: {} }],
      ['GET', '/api/history', undefined],
      ['GET', '/api/consultations', undefined],
    ];
    for (const [method, endpoint, payload] of checksAfterRevoke) {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: {
          Authorization: `Bearer ${freshPatientToken2}`,
          ...(payload ? { 'Content-Type': 'application/json' } : {}),
        },
        body: payload ? JSON.stringify(payload) : undefined,
      });
      assert.equal(res.status, 403, `Expected 403 for revoked patient ${method} ${endpoint}`);
    }

    // Healthcare Professional can call /api/analytics initially, then gets 403 once analytics_access is revoked
    const proAnalyticsOk = await fetch(`${baseUrl}/api/analytics`, {
      headers: { Authorization: `Bearer ${proToken}` },
    });
    assert.equal(proAnalyticsOk.status, 200);

    await fetch(`${baseUrl}/api/admin/users/${proUid}/permissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ permission: 'analytics_access', grant: false }),
    });

    const proAnalyticsDenied = await fetch(`${baseUrl}/api/analytics`, {
      headers: { Authorization: `Bearer ${proToken}` },
    });
    assert.equal(proAnalyticsDenied.status, 403);

    // Admin retains governance + module access, while private chats stay isolated (403)
    const adminAnalyticsOk = await fetch(`${baseUrl}/api/analytics`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminAnalyticsOk.status, 200);
    const adminChatDenied = await fetch(`${baseUrl}/api/consultations`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminChatDenied.status, 403);

    // -------------------------------------------------------------------------
    // B. Persistent Session Revocation Across Fresh Process Restart
    // -------------------------------------------------------------------------
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${freshPatientToken1}` },
    });
    assert.equal(logoutRes.status, 200);

    const revokedImmediate = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${freshPatientToken1}` },
    });
    assert.equal(revokedImmediate.status, 401);

    // Ensure disk store stores only { jti, exp } and NEVER stores raw tokens
    const rawDisk = fs.readFileSync(storePath, 'utf8');
    assert.equal(rawDisk.includes(freshPatientToken1), false);
    assert.equal(rawDisk.includes(freshPatientToken2), false);
    const parsedDisk = JSON.parse(rawDisk) as { revokedTokens?: { jti: string; exp: number }[] };
    assert.equal(parsedDisk.revokedTokens?.length, 1);

    // Spawn a brand-new process with same SESSION_SECRET and MEDIVISION_STORE_PATH:
    // - Revoked freshPatientToken1 MUST still be rejected (401)
    // - Non-revoked freshPatientToken2 MUST stay valid (200)
    // - Pre-reset patientToken1 MUST still be rejected (401) via persisted sessionVersion
    // - Revoked patient permission 'preventive_access' MUST stay revoked (403)
    const crossProcessScript = `
      import assert from 'node:assert/strict';
      import { verifySessionToken } from './server/auth.js';
      import { createApiApp } from './server/app.js';
      const revokedToken = process.env.TEST_REVOKED_TOKEN;
      const activeToken = process.env.TEST_ACTIVE_TOKEN;
      const preResetToken = process.env.TEST_PRE_RESET_TOKEN;
      assert.equal(verifySessionToken(revokedToken), null);
      assert.equal(verifySessionToken(preResetToken), null);
      assert.ok(verifySessionToken(activeToken));
      const app = createApiApp();
      const srv = app.listen(0, '127.0.0.1');
      await new Promise((resolve) => srv.once('listening', resolve));
      const port = srv.address().port;
      const r1 = await fetch('http://127.0.0.1:' + port + '/api/auth/me', {
        headers: { Authorization: 'Bearer ' + revokedToken }
      });
      assert.equal(r1.status, 401);
      const rOld = await fetch('http://127.0.0.1:' + port + '/api/auth/me', {
        headers: { Authorization: 'Bearer ' + preResetToken }
      });
      assert.equal(rOld.status, 401);
      const r2 = await fetch('http://127.0.0.1:' + port + '/api/auth/me', {
        headers: { Authorization: 'Bearer ' + activeToken }
      });
      assert.equal(r2.status, 200);
      const r3 = await fetch('http://127.0.0.1:' + port + '/api/preventive/saved', {
        headers: { Authorization: 'Bearer ' + activeToken }
      });
      assert.equal(r3.status, 403);
      srv.closeAllConnections?.();
      await new Promise((resolve) => srv.close(resolve));
      console.log('CROSS_PROCESS_OK');
    `;

    const crossOut = runTsxSnippet(crossProcessScript, {
      MEDIVISION_STORE_PATH: storePath,
      SESSION_SECRET: sessionSecret,
      MEDIVISION_DISABLE_DISK_PERSIST: '0',
      TEST_REVOKED_TOKEN: freshPatientToken1,
      TEST_ACTIVE_TOKEN: freshPatientToken2,
      TEST_PRE_RESET_TOKEN: patientToken1,
    });
    assert.ok(crossOut.includes('CROSS_PROCESS_OK'));
  } finally {
    const { setCustomEmailSenderForTesting } = await import('./mailer.js');
    setCustomEmailSenderForTesting(null);
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(dir, { recursive: true, force: true });
    if (prevStore === undefined) delete process.env.MEDIVISION_STORE_PATH;
    else process.env.MEDIVISION_STORE_PATH = prevStore;
    if (prevSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSecret;
    if (prevPersist === undefined) delete process.env.MEDIVISION_DISABLE_DISK_PERSIST;
    else process.env.MEDIVISION_DISABLE_DISK_PERSIST = prevPersist;
  }
});
