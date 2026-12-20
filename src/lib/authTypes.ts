export type UserRole = 'ADMIN' | 'HEALTHCARE_PROFESSIONAL' | 'USER';

export type AccountStatus = 'active' | 'pending_approval' | 'rejected' | 'suspended';

export type PermissionKey =
  | 'preventive_access'
  | 'risk_assessment'
  | 'assistant_access'
  | 'anatomy_access'
  | 'analytics_access'
  | 'wellness_access'
  | 'history_access'
  | 'consultations_access'
  | 'dataset_access';

export const ALL_PERMISSIONS: { key: PermissionKey; label: string; description: string; adminOnly?: boolean }[] = [
  { key: 'preventive_access', label: 'Preventive Healthcare', description: 'Guideline-based screening and preventive care planner' },
  { key: 'risk_assessment', label: 'Health Risk Assessments', description: 'Access evidence-based rule-based health assessments' },
  { key: 'assistant_access', label: 'Medical Assistant', description: 'Ask health education questions with cited references' },
  { key: 'anatomy_access', label: '3D Human Anatomy', description: 'Explore the complete head-to-feet anatomical atlas' },
  { key: 'analytics_access', label: 'Healthcare Analytics', description: 'Restricted to Administrators and authorized Healthcare Professionals' },
  { key: 'wellness_access', label: 'Fitness & Nutrition', description: 'Personalized exercise recommendations and dietary plans' },
  { key: 'history_access', label: 'Health History', description: 'View and export personal longitudinal records' },
  { key: 'consultations_access', label: 'Consultations & Chat', description: 'Consent-based patient-to-professional conversations' },
  { key: 'dataset_access', label: 'System Governance Registry', description: 'Administrator-only governance over internal registries and configuration', adminOnly: true },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, PermissionKey[]> = {
  ADMIN: ALL_PERMISSIONS.map((p) => p.key),
  HEALTHCARE_PROFESSIONAL: [
    'preventive_access',
    'risk_assessment',
    'assistant_access',
    'anatomy_access',
    'analytics_access',
    'wellness_access',
    'history_access',
    'consultations_access',
  ],
  USER: [
    'preventive_access',
    'risk_assessment',
    'assistant_access',
    'anatomy_access',
    'wellness_access',
    'history_access',
    'consultations_access',
  ],
};

/**
 * Safely migrates any legacy lowercase role string to the three canonical roles.
 * Obsolete roles are mapped to the least-privileged 'USER' role.
 */
export function normalizeLegacyRole(raw: unknown): UserRole {
  if (typeof raw !== 'string') return 'USER';
  const upper = raw.trim().toUpperCase();
  if (upper === 'ADMIN') return 'ADMIN';
  if (upper === 'HEALTHCARE_PROFESSIONAL' || upper === 'DOCTOR') return 'HEALTHCARE_PROFESSIONAL';
  return 'USER';
}

export interface PatientProfileDetails {
  dateOfBirth?: string;
  phone?: string;
  bloodGroup?: string;
  heightCm?: number;
  weightKg?: number;
  allergies?: string;
  chronicConditions?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
}

export interface ProfessionalDetails {
  licenseNumber?: string;
  specialty?: string;
  institution?: string;
  yearsExperience?: number;
  phone?: string;
  rejectionReason?: string;
}

export interface AuthSessionUser {
  uid: string;
  username?: string;
  displayName: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  permissions: PermissionKey[];
  patientProfile?: PatientProfileDetails;
  professionalDetails?: ProfessionalDetails;
  createdAt?: string;
  lastLoginAt?: string;
}

export interface PortalDefinition {
  role: UserRole;
  path: string;
  dashboardPath: string;
  title: string;
  shortTitle: string;
  tagline: string;
  description: string;
  allowSelfRegistration: boolean;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  buttonBg: string;
  capabilities: string[];
}

export const ROLE_PORTALS: Record<UserRole, PortalDefinition> = {
  ADMIN: {
    role: 'ADMIN',
    path: '/login/admin',
    dashboardPath: '/dashboard/admin',
    title: 'Administrator Portal',
    shortTitle: 'Administrator',
    tagline: 'User governance, platform usage analytics, approvals, and full module access',
    description: 'Manage accounts, approve healthcare professionals, access every health module, inspect platform usage and global healthcare trends, and review audit logs.',
    allowSelfRegistration: false,
    accentBg: 'bg-[#e1eee6]',
    accentText: 'text-[#285a4b]',
    accentBorder: 'border-[#bdd6c9]',
    buttonBg: 'bg-[#285a4b] hover:bg-[#1f473b]',
    capabilities: [
      'Create, edit, suspend, restore, and remove accounts',
      'Approve or reject healthcare professional applications',
      'Platform usage analytics & global health intelligence',
      'Full access to all wellness modules and audit logs',
    ],
  },
  HEALTHCARE_PROFESSIONAL: {
    role: 'HEALTHCARE_PROFESSIONAL',
    path: '/login/professional',
    dashboardPath: '/dashboard/professional',
    title: 'Healthcare Professional Portal',
    shortTitle: 'Healthcare Professional',
    tagline: 'Patient consultations, preventive care reviews, and clinical education tools',
    description: 'Connect with consenting patients, review preventive screening plans, run structured health assessments, explore 3D anatomy, and query referenced clinical guidance.',
    allowSelfRegistration: true,
    accentBg: 'bg-[#ece7f5]',
    accentText: 'text-[#52437d]',
    accentBorder: 'border-[#d2c8e8]',
    buttonBg: 'bg-[#52437d] hover:bg-[#413564]',
    capabilities: [
      'Chat with patients and review consented care records',
      'Preventive healthcare & screening plan review',
      '13 structured health risk assessments with factor charts',
      'Referenced clinical assistant & 3D anatomy',
    ],
  },
  USER: {
    role: 'USER',
    path: '/login/user',
    dashboardPath: '/dashboard/user',
    title: 'Patient & Member Portal',
    shortTitle: 'Patient / Member',
    tagline: 'Personal health tracking, preventive screening plans, and wellness tools',
    description: 'Manage your health profile, build personalized preventive care plans, browse medication safety guidance, plan fitness and nutrition, and message approved doctors.',
    allowSelfRegistration: true,
    accentBg: 'bg-[#f7eae2]',
    accentText: 'text-[#8c4b30]',
    accentBorder: 'border-[#e6cbba]',
    buttonBg: 'bg-[#8c4b30] hover:bg-[#713b25]',
    capabilities: [
      'Chat with approved doctors & control record sharing',
      'Preventive healthcare & guideline-based screening planner',
      'Health assessments, fitness & Indian nutrition planners',
      '3D anatomy, fitness, nutrition & health history',
    ],
  },
};

export const ROLE_ORDER: UserRole[] = ['ADMIN', 'HEALTHCARE_PROFESSIONAL', 'USER'];

export function canAccessRoute(userRole: UserRole | null, targetRole: UserRole): boolean {
  if (!userRole) return false;
  if (userRole === 'ADMIN') return true;
  return userRole === targetRole;
}

export function hasPermission(user: AuthSessionUser | null, permission: PermissionKey): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  if (permission === 'dataset_access') return false;
  return user.permissions.includes(permission);
}
