import test from 'node:test';
import assert from 'node:assert/strict';
import {
  authenticateUser,
  getAuditLogs,
  getAuthStatus,
  hasAnyAdminRecord,
  isBootstrapPasswordRequired,
  isValidEmailAddress,
  registerAccount,
  setupInitialAdminAccount,
  signSessionToken,
  validateInitialAdminInput,
  validateUsername,
  verifyBootstrapPassword,
  verifySessionToken,
} from './auth.js';

test('email and username validators enforce strict format rules', () => {
  assert.equal(isValidEmailAddress('owner@clinic.org'), true);
  assert.equal(isValidEmailAddress('admin'), false);
  assert.equal(isValidEmailAddress('missing-at.org'), false);
  assert.equal(isValidEmailAddress(''), false);

  assert.equal(validateUsername('Chief_Admin.01').ok, true);
  assert.equal(validateUsername('Chief_Admin.01').normalized, 'chief_admin.01');
  assert.equal(validateUsername('ab').ok, false);
  assert.equal(validateUsername('bad name!').ok, false);
  assert.equal(validateUsername('a'.repeat(33)).ok, false);
});

test('bootstrap password verification enforces constant-time matching only when configured', () => {
  assert.equal(isBootstrapPasswordRequired(undefined), false);
  assert.equal(isBootstrapPasswordRequired('   '), false);
  assert.equal(isBootstrapPasswordRequired('secret-boot-key'), true);

  assert.equal(verifyBootstrapPassword(undefined, undefined), true);
  assert.equal(verifyBootstrapPassword('', ''), true);
  assert.equal(verifyBootstrapPassword(undefined, 'secret-boot-key'), false);
  assert.equal(verifyBootstrapPassword('wrong-key', 'secret-boot-key'), false);
  assert.equal(verifyBootstrapPassword('secret-boot-key', 'secret-boot-key'), true);
});

test('validateInitialAdminInput checks name, email, username, confirm password, and bootstrap secret', () => {
  const base = {
    displayName: 'Clinic Owner',
    email: 'owner@clinic.org',
    username: 'clinic_owner',
    password: 'StrongPassword#123',
    confirmPassword: 'StrongPassword#123',
  };

  assert.equal(validateInitialAdminInput(base, undefined).ok, true);
  assert.equal(validateInitialAdminInput({ ...base, confirmPassword: 'Mismatch#123' }, undefined).status, 400);
  assert.equal(validateInitialAdminInput({ ...base, email: 'admin' }, undefined).status, 400);
  assert.equal(validateInitialAdminInput({ ...base, username: 'x' }, undefined).status, 400);
  assert.equal(validateInitialAdminInput({ ...base, password: 'short', confirmPassword: 'short' }, undefined).status, 400);
  assert.equal(validateInitialAdminInput(base, 'boot-secret-99').status, 403);
  assert.equal(validateInitialAdminInput({ ...base, bootstrapPassword: 'wrong' }, 'boot-secret-99').status, 403);
  assert.equal(validateInitialAdminInput({ ...base, bootstrapPassword: 'boot-secret-99' }, 'boot-secret-99').ok, true);
});

test('no hardcoded administrator exists before one-time initial setup', () => {
  const status = getAuthStatus();
  assert.equal(status.requiresAdminSetup, true);
  assert.equal(hasAnyAdminRecord(), false);
  assert.deepEqual(status.roles, ['ADMIN', 'HEALTHCARE_PROFESSIONAL', 'USER']);

  // Confirm old hardcoded credentials or emails are not seeded
  assert.equal(authenticateUser({ email: 'aniruth2311@gmail.com', password: 'password', expectedRole: 'ADMIN' }).ok, false);
  assert.equal(authenticateUser({ email: 'admin@medivision.local', password: 'admin', expectedRole: 'ADMIN' }).ok, false);
});

test('initial admin setup validates bootstrap password, hashes credentials, locks permanently, and enforces uniqueness', () => {
  // Reject missing/incorrect bootstrap secret without locking out setup
  const badBoot = setupInitialAdminAccount(
    {
      displayName: 'Clinic Owner',
      email: 'owner@clinic.org',
      username: 'clinic_owner',
      password: 'OwnerPassword#2026',
      confirmPassword: 'OwnerPassword#2026',
      bootstrapPassword: 'incorrect',
    },
    { configuredBootstrapPassword: 'correct-bootstrap-secret' },
  );
  assert.equal(badBoot.ok, false);
  assert.equal(badBoot.status, 403);
  assert.equal(hasAnyAdminRecord(), false);

  // Register a regular patient account first to confirm email uniqueness blocks collision
  const patient = registerAccount({
    displayName: 'Patient One',
    email: 'taken@clinic.org',
    password: 'PatientPassword#1',
    requestedRole: 'USER',
  });
  assert.equal(patient.ok, true);

  const duplicateEmailAttempt = setupInitialAdminAccount(
    {
      displayName: 'Clinic Owner',
      email: 'taken@clinic.org',
      username: 'clinic_owner',
      password: 'OwnerPassword#2026',
      confirmPassword: 'OwnerPassword#2026',
      bootstrapPassword: 'correct-bootstrap-secret',
    },
    { configuredBootstrapPassword: 'correct-bootstrap-secret' },
  );
  assert.equal(duplicateEmailAttempt.ok, false);
  assert.equal(duplicateEmailAttempt.status, 409);
  assert.equal(hasAnyAdminRecord(), false);

  // Succeed once with valid bootstrap secret and unique email + username
  const created = setupInitialAdminAccount(
    {
      displayName: 'Clinic Owner',
      email: 'Owner@Clinic.org',
      username: 'Clinic_Owner',
      password: 'OwnerPassword#2026',
      confirmPassword: 'OwnerPassword#2026',
      bootstrapPassword: 'correct-bootstrap-secret',
    },
    { configuredBootstrapPassword: 'correct-bootstrap-secret' },
  );
  assert.equal(created.ok, true);
  assert.ok(created.account);
  assert.equal(created.user?.role, 'ADMIN');
  assert.equal(created.user?.email, 'owner@clinic.org');
  assert.equal(created.user?.username, 'clinic_owner');
  // Never expose password hash/salt on SafeUserDTO
  assert.equal('passwordHash' in (created.user ?? {}), false);
  assert.equal('passwordSalt' in (created.user ?? {}), false);
  assert.equal(created.account.passwordHash.equals(Buffer.from('OwnerPassword#2026')), false);

  // Subsequent status check reports setup complete
  assert.equal(getAuthStatus().requiresAdminSetup, false);
  assert.equal(hasAnyAdminRecord(), true);

  // Duplicate setup attempt is permanently rejected with 409
  const second = setupInitialAdminAccount(
    {
      displayName: 'Second Admin',
      email: 'second@clinic.org',
      username: 'second_admin',
      password: 'SecondPassword#2026',
      confirmPassword: 'SecondPassword#2026',
      bootstrapPassword: 'correct-bootstrap-secret',
    },
    { configuredBootstrapPassword: 'correct-bootstrap-secret' },
  );
  assert.equal(second.ok, false);
  assert.equal(second.status, 409);

  // Authenticate with the owner-created email and password, reject wrong password or wrong portal
  assert.equal(
    authenticateUser({ email: 'owner@clinic.org', password: 'WrongPassword', expectedRole: 'ADMIN' }).ok,
    false,
  );
  assert.equal(
    authenticateUser({ email: 'owner@clinic.org', password: 'OwnerPassword#2026', expectedRole: 'USER' }).ok,
    false,
  );
  const loginOk = authenticateUser({
    email: 'owner@clinic.org',
    password: 'OwnerPassword#2026',
    expectedRole: 'ADMIN',
  });
  assert.equal(loginOk.ok, true);

  // Verify signed session token encodes ADMIN role and survives verification
  const token = signSessionToken(created.account);
  const session = verifySessionToken(token);
  assert.equal(session?.role, 'ADMIN');
  assert.equal(session?.email, 'owner@clinic.org');

  // Audit logs record setup events and never leak secrets
  const serializedLogs = JSON.stringify(getAuditLogs(50));
  assert.equal(serializedLogs.includes('ADMIN_INITIAL_SETUP_DENIED'), true);
  assert.equal(serializedLogs.includes('ADMIN_INITIAL_SETUP_BLOCKED'), true);
  assert.equal(serializedLogs.includes('ADMIN_INITIAL_SETUP'), true);
  assert.equal(serializedLogs.includes('correct-bootstrap-secret'), false);
  assert.equal(serializedLogs.includes('OwnerPassword#2026'), false);
});
