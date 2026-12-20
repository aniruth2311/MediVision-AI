import React, { createContext, useCallback, useContext, useState } from 'react';
import { signOut as firebaseSignOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import type {
  AuthSessionUser,
  PatientProfileDetails,
  ProfessionalDetails,
  UserRole,
} from '../lib/authTypes';

interface RegisterPayload {
  email: string;
  password: string;
  displayName: string;
  requestedRole: 'USER' | 'HEALTHCARE_PROFESSIONAL';
  patientProfile?: PatientProfileDetails;
  professionalDetails?: ProfessionalDetails;
}

interface InitialAdminSetupPayload {
  displayName: string;
  email: string;
  username: string;
  password: string;
  confirmPassword: string;
  bootstrapPassword?: string;
}

interface AuthContextValue {
  user: AuthSessionUser | null;
  token: string | null;
  authReady: boolean;
  loading: boolean;
  authError: string | null;
  clearError: () => void;
  login: (email: string, password: string, expectedRole: UserRole) => Promise<AuthSessionUser>;
  setupInitialAdmin: (payload: InitialAdminSetupPayload) => Promise<AuthSessionUser>;
  register: (payload: RegisterPayload) => Promise<{ message: string; user: AuthSessionUser }>;
  requestPasswordRecovery: (email: string) => Promise<{ message: string; emailDeliveryConfigured: boolean; expiresInMinutes?: number }>;
  verifyPasswordResetCode: (params: { email?: string; code?: string; token?: string }) => Promise<{ email: string }>;
  confirmPasswordReset: (params: {
    email?: string;
    code?: string;
    token?: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<string>;
  refreshUser: () => Promise<void>;
  setUpdatedUser: (updated: AuthSessionUser) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearError = useCallback(() => setAuthError(null), []);

  const login = useCallback(
    async (email: string, password: string, expectedRole: UserRole): Promise<AuthSessionUser> => {
      setLoading(true);
      setAuthError(null);
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, expectedRole }),
        });
        const data = (await res.json()) as {
          token?: string;
          user?: AuthSessionUser;
          error?: string;
        };
        if (!res.ok || !data.token || !data.user) {
          const msg = data.error || 'Unable to sign in. Please verify your email and password.';
          setAuthError(msg);
          throw new Error(msg);
        }
        setToken(data.token);
        setUser(data.user);
        return data.user;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const setupInitialAdmin = useCallback(
    async (payload: InitialAdminSetupPayload): Promise<AuthSessionUser> => {
      setLoading(true);
      setAuthError(null);
      try {
        const res = await fetch('/api/auth/setup-admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          token?: string;
          user?: AuthSessionUser;
          error?: string;
        };
        if (!res.ok || !data.token || !data.user) {
          const msg = data.error || 'Initial administrator setup could not be completed.';
          setAuthError(msg);
          throw new Error(msg);
        }
        setToken(data.token);
        setUser(data.user);
        return data.user;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<{ message: string; user: AuthSessionUser }> => {
      setLoading(true);
      setAuthError(null);
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          user?: AuthSessionUser;
          message?: string;
          error?: string;
        };
        if (!res.ok || !data.user) {
          const msg = data.error || 'Registration could not be completed.';
          setAuthError(msg);
          throw new Error(msg);
        }
        return {
          user: data.user,
          message: data.message || 'Account created successfully.',
        };
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const requestPasswordRecovery = useCallback(async (email: string) => {
    setLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as {
        message?: string;
        emailDeliveryConfigured?: boolean;
        expiresInMinutes?: number;
        error?: string;
      };
      if (!res.ok) {
        const msg = data.error || 'Unable to send password recovery email.';
        setAuthError(msg);
        throw new Error(msg);
      }
      return {
        message:
          data.message ||
          'If an eligible account matches that email address, a verification code and reset link have been sent.',
        emailDeliveryConfigured: Boolean(data.emailDeliveryConfigured),
        expiresInMinutes: data.expiresInMinutes,
      };
    } finally {
      setLoading(false);
    }
  }, []);

  const verifyPasswordResetCode = useCallback(
    async (params: { email?: string; code?: string; token?: string }) => {
      setLoading(true);
      setAuthError(null);
      try {
        const res = await fetch('/api/auth/verify-reset-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const data = (await res.json()) as { ok?: boolean; email?: string; error?: string };
        if (!res.ok || !data.email) {
          const msg = data.error || 'Invalid or expired verification challenge.';
          setAuthError(msg);
          throw new Error(msg);
        }
        return { email: data.email };
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const confirmPasswordReset = useCallback(
    async (params: {
      email?: string;
      code?: string;
      token?: string;
      newPassword: string;
      confirmPassword: string;
    }) => {
      setLoading(true);
      setAuthError(null);
      try {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const data = (await res.json()) as { message?: string; error?: string };
        if (!res.ok) {
          const msg = data.error || 'Could not update password.';
          setAuthError(msg);
          throw new Error(msg);
        }
        return data.message || 'Password updated successfully.';
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { user?: AuthSessionUser };
        if (data.user) setUser(data.user);
      }
    } catch {
      // Ignore transient refresh failure
    }
  }, [token]);

  const setUpdatedUser = useCallback((updated: AuthSessionUser) => {
    setUser(updated);
  }, []);

  const logout = useCallback(async () => {
    const currentToken = token;
    setToken(null);
    setUser(null);
    setAuthError(null);
    setLoading(true);
    try {
      if (currentToken) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${currentToken}` },
        }).catch(() => {});
      }
      if (auth.currentUser) {
        await firebaseSignOut(auth).catch(() => {});
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        authReady: true,
        loading,
        authError,
        clearError,
        login,
        setupInitialAdmin,
        register,
        requestPasswordRecovery,
        verifyPasswordResetCode,
        confirmPasswordReset,
        refreshUser,
        setUpdatedUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
