import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, KeyRound, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { ROLE_ORDER, ROLE_PORTALS, type UserRole } from '../lib/authTypes';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from '../components/BrandLogo';
import { PasswordInput } from '../components/PasswordInput';
import { NumericInput } from '../components/NumericInput';
import { parseNumericField } from '../lib/numericInput';

interface LoginPortalProps {
  selectedRole: UserRole | null;
  initialMode?: 'signin' | 'signup';
  onNavigate: (path: string) => void;
}

export function LoginPortal({ selectedRole, initialMode = 'signin', onNavigate }: LoginPortalProps) {
  const {
    login,
    setupInitialAdmin,
    register,
    loading,
    authError,
    clearError,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>(
    selectedRole === 'ADMIN' ? 'signin' : initialMode,
  );
  const [requiresAdminSetup, setRequiresAdminSetup] = useState(false);
  const [bootstrapPasswordRequired, setBootstrapPasswordRequired] = useState(false);
  const [authStatusLoaded, setAuthStatusLoaded] = useState(selectedRole !== 'ADMIN');

  // Sign In fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Shared Sign Up fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPhone, setRegPhone] = useState('');

  // Patient fields
  const [dob, setDob] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');

  // Healthcare Professional fields
  const [licenseNumber, setLicenseNumber] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [institution, setInstitution] = useState('');
  const [yearsExperience, setYearsExperience] = useState('');

  // First-run Administrator setup fields
  const [adminSetupName, setAdminSetupName] = useState('');
  const [adminSetupEmail, setAdminSetupEmail] = useState('');
  const [adminSetupUsername, setAdminSetupUsername] = useState('');
  const [adminSetupPassword, setAdminSetupPassword] = useState('');
  const [adminSetupConfirmPassword, setAdminSetupConfirmPassword] = useState('');
  const [adminSetupBootstrapPassword, setAdminSetupBootstrapPassword] = useState('');

  const [feedback, setFeedback] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    clearError();
    setLocalError('');
    setFeedback('');
    if (selectedRole === 'ADMIN') {
      setMode('signin');
      return;
    }
    setMode(initialMode);
  }, [selectedRole, initialMode, clearError]);

  useEffect(() => {
    let active = true;
    if (selectedRole === 'ADMIN') {
      setAuthStatusLoaded(false);
    }
    fetch('/api/auth/status')
      .then((res) => res.json())
      .then(
        (data: {
          requiresAdminSetup?: boolean;
          bootstrapPasswordRequired?: boolean;
        }) => {
          if (!active) return;
          setRequiresAdminSetup(Boolean(data.requiresAdminSetup));
          setBootstrapPasswordRequired(Boolean(data.bootstrapPasswordRequired));
          setAuthStatusLoaded(true);
        },
      )
      .catch(() => {
        if (!active) return;
        setRequiresAdminSetup(false);
        setBootstrapPasswordRequired(false);
        setAuthStatusLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [selectedRole]);

  if (!selectedRole) {
    return (
      <main className="mx-auto max-w-[1120px] px-5 py-14 sm:px-8">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="mb-8 inline-flex items-center gap-1.5 text-sm font-medium text-[#415752] hover:text-[#1e2f2b] cursor-pointer"
        >
          <ArrowLeft size={15} /> Back to Home
        </button>

        <div className="max-w-2xl space-y-3">
          <p className="text-sm font-medium text-[#2d6f67]">MediVision AI Access</p>
          <h1 className="font-display text-3xl font-bold tracking-[-0.025em] text-[#1e2f2b] sm:text-4xl">
            Choose your sign-in portal
          </h1>
          <p className="text-sm leading-relaxed text-[#415752]">
            Select the workspace tailored to your account. Patients and healthcare professionals can
            register directly; professional accounts are reviewed by an administrator before activation.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {ROLE_ORDER.map((roleKey) => {
            const p = ROLE_PORTALS[roleKey];
            return (
              <motion.div
                key={p.role}
                whileHover={{ y: -4 }}
                transition={{ duration: 0.18 }}
                className={`rounded-2xl border ${p.accentBorder} ${p.accentBg} p-6 flex flex-col justify-between space-y-6`}
              >
                <div className="space-y-3">
                  <p className={`text-xs font-semibold ${p.accentText}`}>
                    {p.allowSelfRegistration ? 'Sign In · Sign Up' : 'Restricted Administrator Access'}
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#1e2f2b]">{p.title}</h2>
                  <p className="text-xs leading-relaxed text-[#3e544f]">{p.description}</p>
                  <ul className="space-y-1.5 pt-2 text-xs text-[#2f4540]">
                    {p.capabilities.map((cap) => (
                      <li key={cap}>· {cap}</li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(p.path)}
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold text-[#f7faf8] cursor-pointer ${p.buttonBg}`}
                >
                  Open Portal <ArrowRight size={15} />
                </button>
              </motion.div>
            );
          })}
        </div>
      </main>
    );
  }

  const portal = ROLE_PORTALS[selectedRole];

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setFeedback('');
    if (!email.trim() || !password) {
      setLocalError('Please enter both your email address and password.');
      return;
    }
    try {
      const signedIn = await login(email.trim(), password, selectedRole);
      onNavigate(ROLE_PORTALS[signedIn.role].dashboardPath);
    } catch {
      // Displayed via authError
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setFeedback('');
    if (!portal.allowSelfRegistration) {
      setLocalError('Administrator registration is restricted.');
      return;
    }
    if (regName.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) {
      setLocalError('Please provide your full name and a valid email address.');
      return;
    }
    if (regPassword.length < 8) {
      setLocalError('Password must be at least 8 characters long.');
      return;
    }
    let parsedYearsExp: number | undefined;
    if (selectedRole === 'HEALTHCARE_PROFESSIONAL') {
      if (!licenseNumber.trim() || !specialty.trim() || !institution.trim()) {
        setLocalError('Please provide your medical license number, specialty, and institution.');
        return;
      }
      const expCheck = parseNumericField(yearsExperience, {
        label: 'Years of Experience',
        min: 0,
        max: 70,
        integer: true,
        required: false,
      });
      if (!expCheck.ok) {
        setLocalError(expCheck.error);
        return;
      }
      parsedYearsExp = expCheck.value;
    }
    try {
      const res = await register({
        displayName: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        requestedRole: selectedRole === 'HEALTHCARE_PROFESSIONAL' ? 'HEALTHCARE_PROFESSIONAL' : 'USER',
        patientProfile:
          selectedRole === 'USER'
            ? {
                dateOfBirth: dob || undefined,
                phone: regPhone || undefined,
                bloodGroup: bloodGroup || undefined,
                emergencyContactName: emergencyName || undefined,
                emergencyContactPhone: emergencyPhone || undefined,
              }
            : undefined,
        professionalDetails:
          selectedRole === 'HEALTHCARE_PROFESSIONAL'
            ? {
                licenseNumber: licenseNumber.trim(),
                specialty: specialty.trim(),
                institution: institution.trim(),
                yearsExperience: parsedYearsExp,
                phone: regPhone || undefined,
              }
            : undefined,
      });
      setFeedback(res.message);
      setEmail(regEmail.trim());
      setRegPassword('');
      setMode('signin');
    } catch {
      // Displayed via authError
    }
  };

  const handleInitialAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setFeedback('');
    clearError();
    const trimmedName = adminSetupName.trim();
    const trimmedEmail = adminSetupEmail.trim();
    const trimmedUsername = adminSetupUsername.trim().toLowerCase();
    if (trimmedName.length < 2) {
      setLocalError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLocalError('Please enter a valid administrator email address.');
      return;
    }
    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(trimmedUsername)) {
      setLocalError('Administrator username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.');
      return;
    }
    if (adminSetupPassword.length < 8) {
      setLocalError('Password must be at least 8 characters long.');
      return;
    }
    if (adminSetupPassword !== adminSetupConfirmPassword) {
      setLocalError('Password and confirm password do not match.');
      return;
    }
    if (bootstrapPasswordRequired && !adminSetupBootstrapPassword.trim()) {
      setLocalError('Please enter the server-configured bootstrap authorization password.');
      return;
    }
    try {
      await setupInitialAdmin({
        displayName: trimmedName,
        email: trimmedEmail,
        username: trimmedUsername,
        password: adminSetupPassword,
        confirmPassword: adminSetupConfirmPassword,
        bootstrapPassword: bootstrapPasswordRequired ? adminSetupBootstrapPassword : undefined,
      });
      setRequiresAdminSetup(false);
      setAdminSetupPassword('');
      setAdminSetupConfirmPassword('');
      setAdminSetupBootstrapPassword('');
      onNavigate(ROLE_PORTALS.ADMIN.dashboardPath);
    } catch (err) {
      // Refresh auth status in case another request completed initialization first.
      fetch('/api/auth/status')
        .then((r) => r.json())
        .then((data: { requiresAdminSetup?: boolean; bootstrapPasswordRequired?: boolean }) => {
          setRequiresAdminSetup(Boolean(data.requiresAdminSetup));
          setBootstrapPasswordRequired(Boolean(data.bootstrapPasswordRequired));
        })
        .catch(() => {});
      if (err instanceof Error && err.message) {
        setLocalError(err.message);
      }
    }
  };

  return (
    <main className="mx-auto max-w-[1060px] px-5 py-12 sm:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#415752] hover:text-[#1e2f2b] cursor-pointer"
        >
          <ArrowLeft size={15} /> All Portals
        </button>
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#5d736e]">
          {ROLE_ORDER.filter((r) => r !== selectedRole).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onNavigate(ROLE_PORTALS[r].path)}
              className="hover:text-[#1e2f2b] underline-offset-2 hover:underline cursor-pointer"
            >
              {ROLE_PORTALS[r].shortTitle}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-stretch">
        <div className={`lg:col-span-5 rounded-2xl border ${portal.accentBorder} ${portal.accentBg} p-7 flex flex-col justify-between space-y-6`}>
          <div className="space-y-4">
            <BrandLogo />
            <div className="pt-2 space-y-2">
              <p className={`text-xs font-semibold ${portal.accentText}`}>
                Dedicated Access · {portal.shortTitle}
              </p>
              <h1 className="font-display text-2xl font-bold text-[#1e2f2b]">{portal.title}</h1>
              <p className="text-sm leading-relaxed text-[#3e544f]">{portal.description}</p>
            </div>
            <ul className="space-y-2 pt-2 text-xs text-[#2e443f]">
              {portal.capabilities.map((cap) => (
                <li key={cap} className="flex items-start gap-2">
                  <ShieldCheck size={14} className={`mt-0.5 shrink-0 ${portal.accentText}`} />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-[#f5faf7]/85 border border-[rgba(30,47,43,0.10)] p-3.5 text-xs text-[#415752] leading-relaxed">
            {selectedRole === 'ADMIN'
              ? 'Administrator accounts are strictly provisioned by an existing verified administrator. All sign-in and account changes are recorded with trusted timestamps.'
              : selectedRole === 'HEALTHCARE_PROFESSIONAL'
                ? 'New healthcare professional registrations remain pending until reviewed and approved by a platform administrator.'
                : 'Your personal profile, health assessments, and activity history are strictly scoped to your account.'}
          </div>
        </div>

        <div className="lg:col-span-7 surface-panel rounded-2xl p-7 sm:p-8 space-y-6">
          {selectedRole === 'ADMIN' && !authStatusLoaded ? (
            <div className="py-12 text-center space-y-3" role="status" aria-live="polite">
              <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-[#bdd6c9] border-t-[#285a4b]" />
              <p className="text-xs font-medium text-[#415752]">Checking administrator access status...</p>
            </div>
          ) : selectedRole === 'ADMIN' && requiresAdminSetup ? (
            <form onSubmit={handleInitialAdminSetup} className="space-y-5" noValidate>
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#285a4b]">
                  <KeyRound size={14} /> One-Time Initial Setup
                </div>
                <h2 className="font-display text-2xl font-bold text-[#1e2f2b]">Initial Administrator Setup</h2>
                <p className="text-xs leading-relaxed text-[#415752]">
                  No administrator account exists yet. Create the single initial administrator account below.
                  Once completed, this setup form locks permanently and future visits show the normal Sign In form.
                </p>
              </div>

              {(localError || authError) && (
                <p role="alert" className="rounded-lg bg-[#fae6df] border border-[#e5b8aa] px-3.5 py-2.5 text-xs font-medium text-[#7a3520]">
                  {localError || authError}
                </p>
              )}

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="admin-setup-name" className="text-xs font-semibold text-[#2d433e]">
                    Full Name *
                  </label>
                  <input
                    id="admin-setup-name"
                    type="text"
                    autoComplete="name"
                    value={adminSetupName}
                    onChange={(e) => setAdminSetupName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3.5 py-2.5 text-sm text-[#1e2f2b] focus:border-[#285a4b] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="admin-setup-username" className="text-xs font-semibold text-[#2d433e]">
                    Administrator Username *
                  </label>
                  <input
                    id="admin-setup-username"
                    type="text"
                    autoComplete="username"
                    value={adminSetupUsername}
                    onChange={(e) => setAdminSetupUsername(e.target.value)}
                    placeholder="e.g. chief_admin"
                    className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3.5 py-2.5 text-sm text-[#1e2f2b] focus:border-[#285a4b] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-setup-email" className="text-xs font-semibold text-[#2d433e]">
                  Email Address *
                </label>
                <input
                  id="admin-setup-email"
                  type="email"
                  autoComplete="email"
                  value={adminSetupEmail}
                  onChange={(e) => setAdminSetupEmail(e.target.value)}
                  placeholder="name@organization.org"
                  className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3.5 py-2.5 text-sm text-[#1e2f2b] focus:border-[#285a4b] focus:outline-none"
                />
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="admin-setup-password" className="text-xs font-semibold text-[#2d433e]">
                    New Administrator Password *
                  </label>
                  <PasswordInput
                    id="admin-setup-password"
                    autoComplete="new-password"
                    value={adminSetupPassword}
                    onChange={(e) => setAdminSetupPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3.5 py-2.5 text-sm text-[#1e2f2b] focus:border-[#285a4b] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="admin-setup-confirm-password" className="text-xs font-semibold text-[#2d433e]">
                    Confirm Password *
                  </label>
                  <PasswordInput
                    id="admin-setup-confirm-password"
                    autoComplete="new-password"
                    value={adminSetupConfirmPassword}
                    onChange={(e) => setAdminSetupConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3.5 py-2.5 text-sm text-[#1e2f2b] focus:border-[#285a4b] focus:outline-none"
                  />
                </div>
              </div>

              {bootstrapPasswordRequired && (
                <div className="space-y-1.5 rounded-xl border border-[#bdd6c9] bg-[#e5f1ea] p-4">
                  <label htmlFor="admin-setup-bootstrap-password" className="text-xs font-semibold text-[#1f5143]">
                    Bootstrap Authorization Password (ADMIN_BOOTSTRAP_PASSWORD) *
                  </label>
                  <PasswordInput
                    id="admin-setup-bootstrap-password"
                    autoComplete="off"
                    value={adminSetupBootstrapPassword}
                    onChange={(e) => setAdminSetupBootstrapPassword(e.target.value)}
                    placeholder="Enter server-configured bootstrap password"
                    className="w-full rounded-lg border border-[#b2d1c1] bg-[#f7fbf9] px-3.5 py-2.5 text-sm text-[#1e2f2b] focus:border-[#285a4b] focus:outline-none"
                  />
                  <p className="text-[11px] leading-relaxed text-[#2e5246]">
                    This server requires the configured bootstrap authorization password to approve initial administrator creation.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-[#f7faf8] cursor-pointer disabled:opacity-60 ${portal.buttonBg}`}
              >
                <ShieldCheck size={16} />
                {loading ? 'Creating Administrator...' : 'Create Administrator Account'}
              </button>
            </form>
          ) : (
            <>
              {/* Portal Mode Switcher: Sign Up is available ONLY for Patient & Healthcare Professional portals */}
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#e4eee8] p-1" role="tablist" aria-label="Authentication mode">
                {(portal.allowSelfRegistration
                  ? [
                      { id: 'signin', label: 'Sign In' },
                      { id: 'signup', label: 'Sign Up' },
                    ]
                  : [{ id: 'signin', label: 'Sign In' }]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={mode === tab.id}
                    onClick={() => {
                      clearError();
                      setLocalError('');
                      setFeedback('');
                      setMode(tab.id as typeof mode);
                    }}
                    className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                      mode === tab.id ? 'bg-[#f8fbf9] text-[#1e2f2b] shadow-sm' : 'text-[#415752] hover:text-[#1e2f2b]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {feedback && (
                <p role="status" className="rounded-lg bg-[#dff0e8] border border-[#b6d7c7] px-3.5 py-2.5 text-xs font-medium text-[#1f5143]">
                  {feedback}
                </p>
              )}

              {(localError || authError) && (
                <p role="alert" className="rounded-lg bg-[#fae6df] border border-[#e5b8aa] px-3.5 py-2.5 text-xs font-medium text-[#7a3520]">
                  {localError || authError}
                </p>
              )}

          {mode === 'signin' && (
            <form onSubmit={handleSignIn} className="space-y-4" noValidate>
              <div className="space-y-1">
                <h2 className="font-display text-xl font-bold text-[#1e2f2b]">Sign in to your account</h2>
                <p className="text-xs text-[#5d736e]">Enter the email address and password associated with your account.</p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="signin-email" className="text-xs font-semibold text-[#2d433e]">Email Address</label>
                <input
                  id="signin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3.5 py-2.5 text-sm text-[#1e2f2b] focus:border-[#2d6f67] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="signin-password" className="text-xs font-semibold text-[#2d433e]">Password</label>
                <PasswordInput
                  id="signin-password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3.5 py-2.5 text-sm text-[#1e2f2b] focus:border-[#2d6f67] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-[#f7faf8] cursor-pointer disabled:opacity-60 ${portal.buttonBg}`}
              >
                <Lock size={15} />
                {loading ? 'Signing in...' : `Sign In`}
              </button>

              {portal.allowSelfRegistration && (
                <div className="flex items-center justify-end text-xs text-[#5d736e] pt-1">
                  <button
                    type="button"
                    onClick={() => setMode('signup')}
                    className="font-semibold text-[#2d6f67] hover:underline cursor-pointer"
                  >
                    Create an account
                  </button>
                </div>
              )}
            </form>
          )}

          {mode === 'signup' && (
            !portal.allowSelfRegistration ? (
              <div className="rounded-xl bg-[#eef4f0] border border-[rgba(30,47,43,0.10)] p-6 space-y-2.5 text-sm text-[#415752]">
                <h2 className="font-display text-lg font-bold text-[#1e2f2b]">Administrator registration is restricted</h2>
                <p className="text-xs leading-relaxed">
                  New administrator accounts cannot be created publicly. Please contact an existing
                  platform administrator to request authorized access.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSignUp} className="space-y-4" noValidate>
                <div className="space-y-1">
                  <h2 className="font-display text-xl font-bold text-[#1e2f2b]">
                    {selectedRole === 'HEALTHCARE_PROFESSIONAL'
                      ? 'Apply for a Healthcare Professional Account'
                      : 'Create a Patient & Member Account'}
                  </h2>
                  <p className="text-xs text-[#5d736e]">
                    {selectedRole === 'HEALTHCARE_PROFESSIONAL'
                      ? 'Credentials are reviewed by an administrator prior to activation.'
                      : 'Complete your details below to activate your personal health workspace.'}
                  </p>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="reg-name" className="text-xs font-semibold text-[#2d433e]">Full Name *</label>
                    <input id="reg-name" type="text" value={regName} onChange={(e) => setRegName(e.target.value)} placeholder="Full name" className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3 py-2 text-sm" />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="reg-email" className="text-xs font-semibold text-[#2d433e]">Email Address *</label>
                    <input id="reg-email" type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="name@example.com" className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3 py-2 text-sm" />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="reg-password" className="text-xs font-semibold text-[#2d433e]">Password (8+ chars) *</label>
                    <PasswordInput id="reg-password" autoComplete="new-password" value={regPassword} onChange={(e) => setRegPassword(e.target.value)} placeholder="Create a password" className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3 py-2 text-sm" />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="reg-phone" className="text-xs font-semibold text-[#2d433e]">Phone Number</label>
                    <input id="reg-phone" type="tel" value={regPhone} onChange={(e) => setRegPhone(e.target.value)} placeholder="+1 555 010 9988" className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3 py-2 text-sm" />
                  </div>
                </div>

                {selectedRole === 'USER' ? (
                  <div className="grid gap-3.5 sm:grid-cols-2 pt-1">
                    <div className="space-y-1">
                      <label htmlFor="reg-dob" className="text-xs font-semibold text-[#2d433e]">Date of Birth</label>
                      <input id="reg-dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3 py-2 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="reg-blood" className="text-xs font-semibold text-[#2d433e]">Blood Group</label>
                      <select id="reg-blood" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3 py-2 text-sm">
                        <option value="">Select (optional)</option>
                        {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="reg-em-name" className="text-xs font-semibold text-[#2d433e]">Emergency Contact</label>
                      <input id="reg-em-name" type="text" value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} placeholder="Contact name" className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3 py-2 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="reg-em-phone" className="text-xs font-semibold text-[#2d433e]">Emergency Phone</label>
                      <input id="reg-em-phone" type="tel" value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} placeholder="+1 555 010 1122" className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3 py-2 text-sm" />
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3.5 sm:grid-cols-2 pt-1">
                    <div className="space-y-1">
                      <label htmlFor="reg-license" className="text-xs font-semibold text-[#2d433e]">License Number *</label>
                      <input id="reg-license" type="text" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} placeholder="e.g. MD-408921" className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3 py-2 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="reg-specialty" className="text-xs font-semibold text-[#2d433e]">Clinical Specialty *</label>
                      <input id="reg-specialty" type="text" value={specialty} onChange={(e) => setSpecialty(e.target.value)} placeholder="Internal Medicine, Cardiology..." className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3 py-2 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="reg-institution" className="text-xs font-semibold text-[#2d433e]">Hospital / Clinic *</label>
                      <input id="reg-institution" type="text" value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Primary practice location" className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3 py-2 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="reg-exp" className="text-xs font-semibold text-[#2d433e]">Years Experience</label>
                      <NumericInput
                        id="reg-exp"
                        value={yearsExperience}
                        onValueChange={setYearsExperience}
                        placeholder="5"
                        className="w-full rounded-lg border border-[rgba(30,47,43,0.16)] bg-[#f9fcfa] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-[#f7faf8] cursor-pointer disabled:opacity-60 ${portal.buttonBg}`}
                >
                  <UserPlus size={15} />
                  {loading
                    ? 'Submitting...'
                    : selectedRole === 'HEALTHCARE_PROFESSIONAL'
                      ? 'Submit Professional Application'
                      : 'Create Account'}
                </button>
              </form>
            )
          )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
