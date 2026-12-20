import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { Footer } from './components/Footer';
import { TopNav } from './components/TopNav';
import { AuthProvider, useAuth } from './context/AuthContext';
import { hasPermission, ROLE_PORTALS, type PermissionKey, type UserRole } from './lib/authTypes';
import { AdminDashboard } from './pages/dashboards/AdminDashboard';
import { DoctorDashboard } from './pages/dashboards/DoctorDashboard';
import { UserDashboard } from './pages/dashboards/UserDashboard';
import { LandingPage } from './pages/LandingPage';
import { LoginPortal } from './pages/LoginPortal';
import { ModuleWorkspace } from './pages/ModuleWorkspace';
import { AnalyticsModule } from './pages/modules/AnalyticsModule';
import { AnatomyModule } from './pages/modules/AnatomyModule';
import { AssistantModule } from './pages/modules/AssistantModule';
import { ConsultationChatModule } from './pages/modules/ConsultationChatModule';
import { FitnessModule } from './pages/modules/FitnessModule';
import { HealthHistoryModule } from './pages/modules/HealthHistoryModule';
import { NutritionModule } from './pages/modules/NutritionModule';
import { PreventiveCareModule } from './pages/modules/PreventiveCareModule';
import { ProfileModule } from './pages/modules/ProfileModule';
import { RiskPredictionModule } from './pages/modules/RiskPredictionModule';
import { trackPageView } from './lib/trackEvent';

function normalizeInitialPath(): string {
  const raw = window.location.pathname || '/';
  // Safely redirect legacy routes away from removed portals
  if (raw === '/login/researcher' || raw === '/dashboard/researcher') return '/login';
  if (raw === '/login/doctor') return '/login/professional';
  if (raw === '/dashboard/doctor') return '/dashboard/professional';
  if (raw === '/modules/classification') return '/modules/preventive';
  return raw;
}

const MODULE_ROUTE_PERMISSIONS: Record<string, PermissionKey> = {
  '/modules/preventive': 'preventive_access',
  '/modules/chat': 'consultations_access',
  '/modules/risk': 'risk_assessment',
  '/modules/assistant': 'assistant_access',
  '/modules/anatomy': 'anatomy_access',
  '/modules/analytics': 'analytics_access',
  '/modules/fitness': 'wellness_access',
  '/modules/nutrition': 'wellness_access',
  '/modules/history': 'history_access',
};

function AppRouter() {
  const [path, setPath] = useState<string>(normalizeInitialPath);
  const { user, token } = useAuth();

  const navigate = useCallback((nextPath: string) => {
    let target = nextPath;
    if (target === '/login/researcher' || target === '/dashboard/researcher') target = '/login';
    if (target === '/login/doctor') target = '/login/professional';
    if (target === '/dashboard/doctor') target = '/dashboard/professional';
    if (target === '/modules/classification') target = '/modules/preventive';
    if (target !== window.location.pathname) {
      window.history.pushState({}, '', target);
    }
    setPath(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPop = () => setPath(normalizeInitialPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Privacy-safe analytics page-view tracking (no PII, no clinical content)
  useEffect(() => {
    trackPageView(path, token);
  }, [path, token]);

  // Protect dashboard routes cleanly
  useEffect(() => {
    if (path.startsWith('/dashboard/')) {
      if (!user) {
        navigate('/login');
        return;
      }
      if (path === '/dashboard/admin' && user.role !== 'ADMIN') {
        navigate(ROLE_PORTALS[user.role].dashboardPath);
      } else if (
        path === '/dashboard/professional' &&
        user.role !== 'HEALTHCARE_PROFESSIONAL' &&
        user.role !== 'ADMIN'
      ) {
        navigate(ROLE_PORTALS[user.role].dashboardPath);
      }
    }
  }, [path, user, navigate]);

  // Require login before entering operational modules directly
  if (path.startsWith('/modules/') && !user) {
    return (
      <div className="min-h-screen flex flex-col bg-[#f3efe7]">
        <TopNav currentPath={path} onNavigate={navigate} />
        <main className="flex-1">
          <LoginPortal selectedRole={null} onNavigate={navigate} />
        </main>
        <Footer onNavigate={navigate} />
      </div>
    );
  }

  // Three Login Portals
  if (path === '/login' || path === '/login/admin' || path === '/login/professional' || path === '/login/user') {
    const selectedRole: UserRole | null =
      path === '/login/admin'
        ? 'ADMIN'
        : path === '/login/professional'
          ? 'HEALTHCARE_PROFESSIONAL'
          : path === '/login/user'
            ? 'USER'
            : null;
    return (
      <div className="min-h-screen flex flex-col bg-[#f3efe7]">
        <TopNav currentPath={path} onNavigate={navigate} />
        <main className="flex-1">
          <LoginPortal selectedRole={selectedRole} onNavigate={navigate} />
        </main>
        <Footer onNavigate={navigate} />
      </div>
    );
  }

  // Three Role Dashboards
  if (path === '/dashboard/admin' && user?.role === 'ADMIN') {
    return <AdminDashboard onNavigate={navigate} />;
  }
  if (
    path === '/dashboard/professional' &&
    (user?.role === 'HEALTHCARE_PROFESSIONAL' || user?.role === 'ADMIN')
  ) {
    return <DoctorDashboard onNavigate={navigate} />;
  }
  if (path === '/dashboard/user' && user) {
    return <UserDashboard onNavigate={navigate} />;
  }

  // Enforce per-user module permissions on all /modules/* routes
  const requiredPermission = MODULE_ROUTE_PERMISSIONS[path];
  if (path.startsWith('/modules/') && user && requiredPermission) {
    const analyticsBlockedForPatient = path === '/modules/analytics' && user.role === 'USER';
    if (analyticsBlockedForPatient || !hasPermission(user, requiredPermission)) {
      return (
        <ModuleWorkspace
          currentPath={path}
          title="Module Access Restricted"
          subtitle="Your account does not currently hold active permission for this module"
          onNavigate={navigate}
        >
          <div className="mx-auto max-w-xl rounded-2xl border border-[#e4bfb3] bg-[#f6e5df] p-6 space-y-4 text-[#7e3b25]">
            <h2 className="font-['Plus_Jakarta_Sans'] text-[18px] font-bold">
              Permission Required ({requiredPermission})
            </h2>
            <p className="text-[14px] leading-relaxed">
              Access to this module has been restricted for your account by your platform administrator or role policy.
              Contact your administrator if you need this capability restored.
            </p>
            <button
              type="button"
              onClick={() => navigate(ROLE_PORTALS[user.role].dashboardPath)}
              className="rounded-xl bg-[#285a4b] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#1f473b]"
            >
              Return to Dashboard
            </button>
          </div>
        </ModuleWorkspace>
      );
    }
  }

  // Authenticated Modules
  if (path === '/modules/preventive') {
    return (
      <ModuleWorkspace
        currentPath={path}
        title="Preventive Healthcare & Screening Planner"
        subtitle="Guideline-grounded screening checklists aligned with MoHFW/ICMR, WHO, CDC, USPSTF, and NHS"
        onNavigate={navigate}
      >
        <PreventiveCareModule />
      </ModuleWorkspace>
    );
  }
  if (path === '/modules/chat') {
    const chatTitle =
      user?.role === 'HEALTHCARE_PROFESSIONAL'
        ? 'Chat with Patients'
        : user?.role === 'ADMIN'
          ? 'Consultation Oversight'
          : 'Chat with Doctor';
    const chatSubtitle =
      user?.role === 'ADMIN'
        ? 'Privacy-locked governance oversight — private clinical messages remain participant-only'
        : 'Consent-based, participant-only messaging with approved healthcare professionals';
    return (
      <ModuleWorkspace
        currentPath={path}
        title={chatTitle}
        subtitle={chatSubtitle}
        onNavigate={navigate}
      >
        <ConsultationChatModule onNavigate={navigate} />
      </ModuleWorkspace>
    );
  }
  if (path === '/modules/risk') {
    return (
      <ModuleWorkspace
        currentPath={path}
        title="13 Health Risk Assessments"
        subtitle="Transparent rule-based calculators across cardiovascular, metabolic, organ-system, and lifestyle factors"
        onNavigate={navigate}
      >
        <RiskPredictionModule />
      </ModuleWorkspace>
    );
  }
  if (path === '/modules/assistant') {
    return (
      <ModuleWorkspace
        currentPath={path}
        title="Clinical Reference Assistant"
        subtitle="Health education grounded in 16 curated public medical references"
        onNavigate={navigate}
      >
        <AssistantModule />
      </ModuleWorkspace>
    );
  }
  if (path === '/modules/anatomy') {
    return (
      <ModuleWorkspace
        currentPath={path}
        title="Full-Body 3D Human Anatomy"
        subtitle="Interactive head-to-feet atlas across 7 physiological systems and 12 structures"
        onNavigate={navigate}
      >
        <AnatomyModule />
      </ModuleWorkspace>
    );
  }
  if (path === '/modules/analytics') {
    return (
      <ModuleWorkspace
        currentPath={path}
        title="Platform Usage & Global Healthcare Intelligence"
        subtitle="Live MediVision AI traffic, module rankings, and authoritative World Bank / WHO global indicators"
        onNavigate={navigate}
      >
        <AnalyticsModule onNavigate={navigate} />
      </ModuleWorkspace>
    );
  }
  if (path === '/modules/fitness') {
    return (
      <ModuleWorkspace
        currentPath={path}
        title="Personalized Fitness"
        subtitle="Goal, equipment, and injury-aware exercise recommendations with saved list"
        onNavigate={navigate}
      >
        <FitnessModule />
      </ModuleWorkspace>
    );
  }
  if (path === '/modules/nutrition') {
    return (
      <ModuleWorkspace
        currentPath={path}
        title="Personalized Indian Nutrition Planner"
        subtitle="South Indian, North Indian, and Mixed Indian dietary plans with safe floors and saved plans"
        onNavigate={navigate}
      >
        <NutritionModule />
      </ModuleWorkspace>
    );
  }
  if (path === '/modules/history') {
    return (
      <ModuleWorkspace
        currentPath={path}
        title="Health History"
        subtitle="Unified longitudinal timeline with filtering and CSV export"
        onNavigate={navigate}
      >
        <HealthHistoryModule />
      </ModuleWorkspace>
    );
  }
  if (path === '/modules/profile') {
    return (
      <ModuleWorkspace
        currentPath={path}
        title="Profile Management"
        subtitle="Update your personal health details or professional practice credentials"
        onNavigate={navigate}
      >
        <ProfileModule />
      </ModuleWorkspace>
    );
  }

  // Public Informational Homepage (default)
  return (
    <div className="min-h-screen flex flex-col bg-[#f3efe7]">
      <TopNav currentPath="/" onNavigate={navigate} />
      <main className="flex-1">
        <LandingPage onNavigate={navigate} />
      </main>
      <Footer onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </MotionConfig>
  );
}
