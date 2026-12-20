import React from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarHeart,
  ClipboardList,
  HeartPulse,
  MessageSquareHeart,
  UserCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ModuleWorkspace } from '../ModuleWorkspace';
import { hasPermission, type PermissionKey } from '../../lib/authTypes';

interface DoctorDashboardProps {
  onNavigate: (path: string) => void;
}

const PROFESSIONAL_CARDS: {
  title: string;
  description: string;
  path: string;
  icon: React.FC<{ className?: string }>;
  permission?: PermissionKey;
  tone: string;
}[] = [
  {
    title: 'Chat with Patients',
    description: 'Manage consultation requests, inspect consented patient records, and send guidance.',
    path: '/modules/chat',
    icon: MessageSquareHeart,
    permission: 'consultations_access',
    tone: 'bg-[#e3edf6] border-[#c5d7e8] text-[#2b567a]',
  },
  {
    title: 'Preventive Healthcare',
    description: 'Review age- and country-grounded screening checklists and annotate consented patient plans.',
    path: '/modules/preventive',
    icon: CalendarHeart,
    permission: 'preventive_access',
    tone: 'bg-[#e3efe8] border-[#c6dbd0] text-[#285a4b]',
  },
  {
    title: '13 Health Risk Assessments',
    description: 'Run transparent rule-based cardiovascular, metabolic, organ-system, and lifestyle assessments.',
    path: '/modules/risk',
    icon: HeartPulse,
    permission: 'risk_assessment',
    tone: 'bg-[#e3efe8] border-[#c6dbd0] text-[#285a4b]',
  },
  {
    title: 'Clinical Reference Assistant',
    description: 'Query curated public health guidance with cited references for patient education conversations.',
    path: '/modules/assistant',
    icon: MessageSquareHeart,
    permission: 'assistant_access',
    tone: 'bg-[#eee8f6] border-[#d3c8e6] text-[#52437d]',
  },
  {
    title: 'Full-Body 3D Anatomy',
    description: 'Explore seven physiological systems from head to feet for visual patient explanation.',
    path: '/modules/anatomy',
    icon: BookOpen,
    permission: 'anatomy_access',
    tone: 'bg-[#f7eae2] border-[#e5ccbd] text-[#8c4b30]',
  },
  {
    title: 'Scoped Clinical Analytics',
    description: 'Review authorized consultation metrics, consented risk bands, and your own activity.',
    path: '/modules/analytics',
    icon: BarChart3,
    permission: 'analytics_access',
    tone: 'bg-[#f1ece0] border-[#ddd3ba] text-[#6d5928]',
  },
  {
    title: 'Activity & Health History',
    description: 'Export longitudinal records from your preventive plans, assessments, and wellness logs.',
    path: '/modules/history',
    icon: ClipboardList,
    permission: 'history_access',
    tone: 'bg-[#ece9e1] border-[#d6d2c7] text-[#3a4843]',
  },
  {
    title: 'Clinician Profile',
    description: 'Maintain your practice specialty, institution, license reference, and contact information.',
    path: '/modules/profile',
    icon: UserCircle2,
    tone: 'bg-[#f5f2eb] border-[#d8d3c9] text-[#33423d]',
  },
];

export function DoctorDashboard({ onNavigate }: DoctorDashboardProps) {
  const { user } = useAuth();
  const visibleCards = PROFESSIONAL_CARDS.filter(
    (card) => !card.permission || hasPermission(user, card.permission),
  );

  return (
    <ModuleWorkspace
      currentPath="/dashboard/professional"
      title="Healthcare Professional Dashboard"
      subtitle={`Welcome, ${user?.displayName ?? 'Clinician'} · Verified clinical education tools`}
      onNavigate={onNavigate}
    >
      <div className="mb-6 rounded-2xl border border-[#d1c7e4] bg-[#eee8f6] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[#52437d]">
              Healthcare Professional Account
            </div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-[22px] font-bold text-[#271f3b]">
              {user?.professionalDetails?.specialty || 'Clinical Education & Preventive Care'}
            </h2>
            <p className="text-[14px] text-[#504569]">
              {user?.professionalDetails?.institution
                ? `${user.professionalDetails.institution} · License ${user.professionalDetails.licenseNumber ?? 'Verified'}`
                : 'Use these tools strictly for non-diagnostic education, visual review, and wellness planning.'}
            </p>
          </div>
          {hasPermission(user, 'consultations_access') && (
            <button
              type="button"
              onClick={() => onNavigate('/modules/chat')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#52437d] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#413564]"
            >
              Open Chat with Patients
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.path}
              type="button"
              onClick={() => onNavigate(card.path)}
              className="group flex flex-col justify-between rounded-2xl border border-[#d9d5cc] bg-[#f8f5ef] p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <div>
                <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${card.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c28]">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#505e59]">
                  {card.description}
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#285a4b] group-hover:gap-2 transition-all">
                Open tool <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>
          );
        })}
      </div>
    </ModuleWorkspace>
  );
}
