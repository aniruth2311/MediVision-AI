import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarHeart,
  ClipboardList,
  Dumbbell,
  HeartPulse,
  MessageSquareHeart,
  UserCircle2,
  Utensils,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ModuleWorkspace } from '../ModuleWorkspace';
import { hasPermission, type PermissionKey } from '../../lib/authTypes';

interface UserDashboardProps {
  onNavigate: (path: string) => void;
}

const PATIENT_CARDS: {
  title: string;
  description: string;
  path: string;
  icon: React.FC<{ className?: string }>;
  permission?: PermissionKey;
  tone: string;
}[] = [
  {
    title: 'Chat with Doctor',
    description: 'Find approved healthcare professionals, grant sharing consent, and message securely.',
    path: '/modules/chat',
    icon: MessageSquareHeart,
    permission: 'consultations_access',
    tone: 'bg-[#e3edf6] border-[#c5d7e8] text-[#2b567a]',
  },
  {
    title: 'Preventive Healthcare',
    description: 'Generate age- and country-grounded screening checklists with saved follow-up plans.',
    path: '/modules/preventive',
    icon: CalendarHeart,
    permission: 'preventive_access',
    tone: 'bg-[#e3efe8] border-[#c6dbd0] text-[#285a4b]',
  },
  {
    title: '13 Health Risk Assessments',
    description: 'Transparent rule-based checks across heart, diabetes, kidney, liver, bone, sleep, and more.',
    path: '/modules/risk',
    icon: HeartPulse,
    permission: 'risk_assessment',
    tone: 'bg-[#e3efe8] border-[#c6dbd0] text-[#285a4b]',
  },
  {
    title: 'Medical Information Assistant',
    description: 'Ask plain-language health questions answered from curated public references.',
    path: '/modules/assistant',
    icon: MessageSquareHeart,
    permission: 'assistant_access',
    tone: 'bg-[#eee8f6] border-[#d3c8e6] text-[#52437d]',
  },
  {
    title: 'Personalized Fitness',
    description: 'Generate injury-aware exercise recommendations and manage saved exercises.',
    path: '/modules/fitness',
    icon: Dumbbell,
    permission: 'wellness_access',
    tone: 'bg-[#e4edf6] border-[#c7d9ea] text-[#2d587c]',
  },
  {
    title: 'Indian Nutrition Planner',
    description: 'Build South Indian, North Indian, or mixed dietary plans and revisit saved plans.',
    path: '/modules/nutrition',
    icon: Utensils,
    permission: 'wellness_access',
    tone: 'bg-[#f6eae2] border-[#e6cec0] text-[#8c4b30]',
  },
  {
    title: 'Full-Body 3D Anatomy',
    description: 'Explore an interactive head-to-feet body atlas across seven organ systems.',
    path: '/modules/anatomy',
    icon: BookOpen,
    permission: 'anatomy_access',
    tone: 'bg-[#f2ede0] border-[#dfd4b8] text-[#6d5928]',
  },
  {
    title: 'Health History',
    description: 'Review and export your timeline of assessments, consultations, and saved plans.',
    path: '/modules/history',
    icon: ClipboardList,
    permission: 'history_access',
    tone: 'bg-[#ece9e1] border-[#d6d2c7] text-[#3a4843]',
  },
  {
    title: 'My Health Profile',
    description: 'Update personal metrics, allergies, conditions, and emergency contact details.',
    path: '/modules/profile',
    icon: UserCircle2,
    tone: 'bg-[#f5f2eb] border-[#d8d3c9] text-[#33423d]',
  },
];

export function UserDashboard({ onNavigate }: UserDashboardProps) {
  const { user } = useAuth();
  const visibleCards = PATIENT_CARDS.filter(
    (card) => !card.permission || hasPermission(user, card.permission),
  );

  const heightCm = user?.patientProfile?.heightCm;
  const weightKg = user?.patientProfile?.weightKg;
  const bmi =
    heightCm && weightKg && heightCm > 0
      ? (weightKg / ((heightCm / 100) * (heightCm / 100))).toFixed(1)
      : null;

  return (
    <ModuleWorkspace
      currentPath="/dashboard/user"
      title="Patient & Member Dashboard"
      subtitle={`Welcome, ${user?.displayName ?? 'Member'} · Your personal preventive wellness hub`}
      onNavigate={onNavigate}
    >
      <div className="mb-6 rounded-2xl border border-[#e3cbbd] bg-[#f7ebe3] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[#8c4b30]">
              Personal Wellness Overview
            </div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-[22px] font-bold text-[#2b201b]">
              Good to see you, {user?.displayName ?? 'Member'}
            </h2>
            <p className="text-[14px] text-[#5c4940]">
              {bmi
                ? `Latest profile BMI: ${bmi} kg/m² · Blood group: ${user?.patientProfile?.bloodGroup || 'Not set'}`
                : 'Complete your health profile to track height, weight, allergies, and emergency contacts.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/modules/profile')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#8c4b30] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#713b25]"
          >
            Update Profile
            <ArrowRight className="h-4 w-4" />
          </button>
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
              <div className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#8c4b30] group-hover:gap-2 transition-all">
                Open <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>
          );
        })}
      </div>
    </ModuleWorkspace>
  );
}
