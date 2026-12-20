import React from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarHeart,
  ClipboardList,
  Dumbbell,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  MessageSquareHeart,
  ShieldCheck,
  UserCircle2,
  Utensils,
  ChevronLeft,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { hasPermission, ROLE_PORTALS, type PermissionKey } from '../lib/authTypes';

interface ModuleWorkspaceProps {
  currentPath: string;
  title: string;
  subtitle: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}

interface NavItem {
  path: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  permission?: PermissionKey;
}

const WORKSPACE_ITEMS: NavItem[] = [
  { path: '/modules/chat', label: 'Chat with Doctor', icon: MessageSquareHeart, permission: 'consultations_access' },
  { path: '/modules/preventive', label: 'Preventive Care', icon: CalendarHeart, permission: 'preventive_access' },
  { path: '/modules/risk', label: 'Risk Assessments', icon: HeartPulse, permission: 'risk_assessment' },
  { path: '/modules/assistant', label: 'Medical Assistant', icon: MessageSquareHeart, permission: 'assistant_access' },
  { path: '/modules/anatomy', label: '3D Anatomy', icon: BookOpen, permission: 'anatomy_access' },
  { path: '/modules/analytics', label: 'Analytics', icon: BarChart3, permission: 'analytics_access' },
  { path: '/modules/fitness', label: 'Fitness', icon: Dumbbell, permission: 'wellness_access' },
  { path: '/modules/nutrition', label: 'Nutrition', icon: Utensils, permission: 'wellness_access' },
  { path: '/modules/history', label: 'Health History', icon: ClipboardList, permission: 'history_access' },
  { path: '/modules/profile', label: 'My Profile', icon: UserCircle2 },
];

export function ModuleWorkspace({
  currentPath,
  title,
  subtitle,
  onNavigate,
  children,
}: ModuleWorkspaceProps) {
  const { user, logout } = useAuth();
  const dashboardPath = user ? ROLE_PORTALS[user.role].dashboardPath : '/login';
  const roleLabel = user ? ROLE_PORTALS[user.role].shortTitle : 'Signed Out';

  const visibleItems = WORKSPACE_ITEMS.filter((item) => {
    if (item.path === '/modules/analytics' && user?.role === 'USER') return false;
    if (user?.role === 'ADMIN') return true;
    if (!item.permission) return true;
    return hasPermission(user, item.permission);
  }).map((item) => {
    if (item.path === '/modules/chat') {
      return {
        ...item,
        label:
          user?.role === 'HEALTHCARE_PROFESSIONAL'
            ? 'Chat with Patients'
            : user?.role === 'ADMIN'
              ? 'Consultation Oversight'
              : 'Chat with Doctor',
      };
    }
    return item;
  });

  return (
    <div className="flex min-h-screen bg-[#f2efe8] text-[#1f2926]">
      {/* Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#d9d5cc] bg-[#e9e5dc] lg:flex">
        <div className="flex h-16 items-center border-b border-[#d9d5cc] px-5">
          <button type="button" onClick={() => onNavigate('/')} className="text-left focus:outline-none">
            <BrandLogo />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Workspace navigation">
          <button
            type="button"
            onClick={() => onNavigate(dashboardPath)}
            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium transition-colors ${
              currentPath.startsWith('/dashboard')
                ? 'bg-[#285a4b] text-[#f7f5f0]'
                : 'text-[#31403b] hover:bg-[#ded9ce]'
            }`}
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span>Dashboard</span>
          </button>

          <div className="px-3.5 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-[#5b6863]">
            Health Modules
          </div>

          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = currentPath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium transition-colors ${
                  active
                    ? 'bg-[#dcebe2] text-[#204c3e] font-semibold'
                    : 'text-[#33423d] hover:bg-[#ded9ce]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#d9d5cc] p-4 space-y-3">
          {user && (
            <div className="rounded-xl border border-[#d1cdc2] bg-[#f4f1ea] px-3 py-2.5">
              <div className="truncate text-[13px] font-semibold text-[#1f2926]">
                {user.displayName}
              </div>
              <div className="mt-0.5 text-[12px] text-[#52615c]">{roleLabel}</div>
            </div>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#d1cdc2] bg-[#f4f1ea] px-3 py-2 text-[12px] font-medium text-[#31403b] hover:bg-[#e5e1d7]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Home
            </button>
            {user && (
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  onNavigate('/');
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#d8b8ac] bg-[#f6e8e2] px-3 py-2 text-[12px] font-medium text-[#7e3f28] hover:bg-[#eed9d0]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Out
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[#d9d5cc] bg-[#f5f2eb]/94 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 lg:px-8">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[12px] text-[#52615c] lg:hidden mb-1">
                <button
                  type="button"
                  onClick={() => onNavigate(dashboardPath)}
                  className="inline-flex items-center gap-1 font-medium text-[#285a4b]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Dashboard
                </button>
                <span>·</span>
                <span>{roleLabel}</span>
              </div>
              <h1 className="truncate font-['Plus_Jakarta_Sans'] text-[20px] font-bold tracking-tight text-[#1c2824] sm:text-[22px]">
                {title}
              </h1>
              <p className="truncate text-[13px] text-[#52615c]">{subtitle}</p>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#c8dcd0] bg-[#e3efe7] px-3 py-1.5 text-[12px] font-medium text-[#285a4b]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Non-Diagnostic Health Education
              </span>
              {user && (
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    onNavigate('/');
                  }}
                  className="inline-flex lg:hidden items-center gap-1.5 rounded-lg border border-[#d6d2c9] bg-[#ebe7de] px-3 py-1.5 text-[12px] font-medium text-[#2e3b37]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              )}
            </div>
          </div>

          {/* Mobile horizontal module strip */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-[#e0ddd4] px-4 py-2 lg:hidden">
            <button
              type="button"
              onClick={() => onNavigate(dashboardPath)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] font-medium ${
                currentPath.startsWith('/dashboard')
                  ? 'bg-[#285a4b] text-white'
                  : 'bg-[#e6e2d8] text-[#303e39]'
              }`}
            >
              <Activity className="mr-1 inline h-3.5 w-3.5" />
              Dashboard
            </button>
            {visibleItems.map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] font-medium ${
                  currentPath === item.path
                    ? 'bg-[#dcebe2] text-[#1f4d3f] font-semibold'
                    : 'bg-[#e6e2d8] text-[#303e39]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
