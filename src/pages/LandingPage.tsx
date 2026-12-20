import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarHeart,
  CheckCircle2,
  ClipboardCheck,
  Dumbbell,
  HeartPulse,
  MessageSquareHeart,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  Utensils,
} from 'lucide-react';
import heroImage from '../assets/images/hero_medivision_studio_1797688700593.jpg';
import riskImage from '../assets/images/module_risk_modeling_1797688698772.jpg';
import anatomyImage from '../assets/images/module_anatomy_atlas_1797688700996.jpg';
import clinicImage from '../assets/images/research_lab_light_1797688702046.jpg';
import { ROLE_PORTALS } from '../lib/authTypes';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

const SERVICES = [
  {
    icon: HeartPulse,
    title: 'Whole-Body Health Assessments',
    description:
      'Structured cardiovascular, metabolic, hypertension, respiratory, and vitality questionnaires with transparent factor explanations.',
    tone: 'bg-[#e3efe8] text-[#285a4b] border-[#c8dcd1]',
  },
  {
    icon: CalendarHeart,
    title: 'Preventive Healthcare & Screening Planner',
    description:
      'Personalized age- and country-grounded screening checklists covering routine checkups, metabolic health, vaccines, and follow-up questions.',
    tone: 'bg-[#e4edf6] text-[#2d587c] border-[#c7d9ea]',
  },
  {
    icon: MessageSquareHeart,
    title: 'Referenced Health Education',
    description:
      'Plain-language answers grounded in curated public health guidance from recognized national and global medical organizations.',
    tone: 'bg-[#eee8f6] text-[#52437d] border-[#d6cce7]',
  },
  {
    icon: BookOpen,
    title: 'Complete 3D Body Atlas',
    description:
      'Interactive head-to-feet human anatomy across seven physiological systems to help patients and students understand how organs connect.',
    tone: 'bg-[#f6eae2] text-[#8c4b30] border-[#e6cec0]',
  },
  {
    icon: Dumbbell,
    title: 'Fitness, Nutrition & History',
    description:
      'Injury-aware exercise recommendations, regional Indian meal planning, and an organized personal health timeline.',
    tone: 'bg-[#f2ede0] text-[#6d5928] border-[#dfd4b8]',
  },
];

const JOURNEY_STEPS = [
  {
    step: '01',
    title: 'Create Your Account',
    description:
      'Patients register directly for immediate access. Healthcare professionals submit credential details for administrator review and verification.',
    icon: UserCheck,
  },
  {
    step: '02',
    title: 'Build Your Health Profile',
    description:
      'Record personal baseline details such as allergies, conditions, emergency contacts, or clinical practice information inside a private profile.',
    icon: ClipboardCheck,
  },
  {
    step: '03',
    title: 'Explore Guided Tools',
    description:
      'Use role-appropriate educational tools covering whole-body assessments, anatomy, medication literacy, fitness, nutrition, and quality checklists.',
    icon: Activity,
  },
  {
    step: '04',
    title: 'Track & Discuss With Care Teams',
    description:
      'Export summaries from your health history to support more informed, productive conversations with your licensed healthcare provider.',
    icon: CalendarHeart,
  },
];

const BENEFITS = [
  {
    label: 'Health Risk Assessments',
    value: 13,
    suffix: '',
    detail: 'Cardiovascular, metabolic, organ-system, and lifestyle checks',
  },
  {
    label: 'Preventive Guidelines',
    value: 4,
    suffix: '',
    detail: 'MoHFW/ICMR, USPSTF/CDC, NHS, and WHO reference sets',
  },
  {
    label: 'Curated Health Sources',
    value: 16,
    suffix: '+',
    detail: 'Public clinical and wellness references cited clearly',
  },
  {
    label: 'Account Role Portals',
    value: 3,
    suffix: '',
    detail: 'Patient, Healthcare Professional, and Administrator',
  },
];

function AnimatedCounter({ target, suffix }: { target: number; suffix: string }) {
  const prefersReduced = useReducedMotion();
  const [count, setCount] = useState(prefersReduced ? target : 0);

  useEffect(() => {
    if (prefersReduced) {
      setCount(target);
      return;
    }
    let frame = 0;
    const totalFrames = 28;
    const timer = window.setInterval(() => {
      frame += 1;
      const next = Math.round((frame / totalFrames) * target);
      setCount(Math.min(target, next));
      if (frame >= totalFrames) window.clearInterval(timer);
    }, 32);
    return () => window.clearInterval(timer);
  }, [target, prefersReduced]);

  return (
    <span>
      {count}
      {suffix}
    </span>
  );
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const prefersReduced = useReducedMotion();
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTopic, setContactTopic] = useState('Patient Support');
  const [contactMessage, setContactMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleInquiry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim() || !contactMessage.trim()) return;
    setSubmitted(true);
    setContactName('');
    setContactEmail('');
    setContactMessage('');
  };

  return (
    <div className="bg-[#f3efe7] text-[#1f2b27]">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#ddd8ce] bg-gradient-to-br from-[#e7f1ea] via-[#f3efe7] to-[#eae5f3]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-5 py-16 lg:grid-cols-12 lg:px-8 lg:py-24">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#bdd6c9] bg-[#e2eee7] px-3 py-1.5 text-[12px] font-semibold uppercase tracking-wide text-[#245647]">
              <ShieldCheck className="h-4 w-4" />
              Preventive Healthcare &amp; Education
            </div>

            <h1 className="font-['Plus_Jakarta_Sans'] text-[38px] font-bold leading-[1.12] tracking-tight text-[#1a2823] sm:text-[48px] lg:text-[52px]">
              Clear, compassionate health insight for every stage of care.
            </h1>

            <p className="max-w-xl text-[16px] leading-relaxed text-[#46544f] sm:text-[17px]">
              MediVision AI brings together guided preventive assessments, full-body anatomy
              education, medication safety guides, and wellness planning in a calm, secure space
              built for both patients and verified healthcare professionals.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate(ROLE_PORTALS.USER.path)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#285a4b] px-5 py-3 text-[14px] font-semibold text-[#f8f6f2] transition-colors hover:bg-[#1e463a]"
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate(ROLE_PORTALS.USER.path)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#c8c5bc] bg-[#f7f4ed] px-5 py-3 text-[14px] font-semibold text-[#23322d] transition-colors hover:bg-[#ebe7dd]"
              >
                Patient Sign In
              </button>
              <button
                type="button"
                onClick={() => onNavigate(ROLE_PORTALS.HEALTHCARE_PROFESSIONAL.path)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#cec5e0] bg-[#ece7f5] px-5 py-3 text-[14px] font-semibold text-[#4c3d75] transition-colors hover:bg-[#e1d9ee]"
              >
                Healthcare Professionals
              </button>
            </div>

            <p className="text-[12px] leading-relaxed text-[#5c6863]">
              Educational platform only — MediVision AI supports informed conversations with your
              clinician and does not provide medical diagnoses or emergency triage.
            </p>
          </motion.div>

          {/* Animated Healthcare Visual Composition */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.1 }}
            className="relative lg:col-span-6"
          >
            <div className="relative overflow-hidden rounded-3xl border border-[#d6d1c6] bg-[#e9e5dc] shadow-[0_20px_50px_-24px_rgba(34,52,46,0.28)]">
              <img
                src={heroImage}
                alt="Bright modern healthcare consultation environment illustrating calm preventive wellness"
                className="h-[320px] w-full object-cover sm:h-[420px]"
              />
              {/* Subtle animated ECG wellness ribbon overlay */}
              <div className="border-t border-[#d8d3c8] bg-[#f4f1ea]/95 px-5 py-3.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <HeartPulse className="h-5 w-5 text-[#285a4b]" />
                    <span className="text-[13px] font-semibold text-[#23322d]">
                      Preventive Wellness Companion
                    </span>
                  </div>
                  <svg
                    viewBox="0 0 180 28"
                    className="h-7 w-36 shrink-0"
                    aria-hidden="true"
                  >
                    <motion.path
                      d="M 2 14 L 32 14 L 42 14 L 49 6 L 56 23 L 64 3 L 72 20 L 79 14 L 114 14 L 124 8 L 132 14 L 178 14"
                      fill="none"
                      stroke="#2d6e5a"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={prefersReduced ? false : { pathLength: 0.25, opacity: 0.5 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : { duration: 2.2, repeat: Infinity, repeatType: 'loop', ease: 'easeInOut' }
                      }
                    />
                  </svg>
                </div>
              </div>
            </div>

            {/* Gentle floating informational cards */}
            <motion.div
              animate={prefersReduced ? undefined : { y: [0, -6, 0] }}
              transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
              className="mt-4 grid grid-cols-2 gap-3 sm:mt-0 sm:flex sm:flex-col sm:absolute sm:-left-5 sm:top-8 sm:w-52"
            >
              <div className="rounded-2xl border border-[#c9ded2] bg-[#e5f1ea] px-4 py-3 shadow-sm">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#2d6250]">
                  Guided Care
                </div>
                <div className="mt-0.5 text-[14px] font-bold text-[#1e3a31]">
                  13 Health Assessments
                </div>
              </div>
              <div className="rounded-2xl border border-[#d6cde6] bg-[#eee8f6] px-4 py-3 shadow-sm">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#52437d]">
                  Anatomy Atlas
                </div>
                <div className="mt-0.5 text-[14px] font-bold text-[#352b54]">
                  Full-Body 3D Model
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Services Overview */}
      <section id="services" className="mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-24">
        <div className="max-w-2xl space-y-3">
          <div className="text-[12px] font-semibold uppercase tracking-wider text-[#285a4b]">
            Healthcare Services Overview
          </div>
          <h2 className="font-['Plus_Jakarta_Sans'] text-[30px] font-bold tracking-tight text-[#1c2824] sm:text-[36px]">
            Thoughtful health guidance organized around real life.
          </h2>
          <p className="text-[15px] leading-relaxed text-[#4f5d58]">
            Every capability inside MediVision AI is available inside your secure, role-appropriate
            account workspace after sign-in.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((service, idx) => {
            const Icon = service.icon;
            return (
              <motion.div
                key={service.title}
                initial={prefersReduced ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.04 }}
                className="flex flex-col rounded-2xl border border-[#d9d5cc] bg-[#f8f5ef] p-6 transition-shadow hover:shadow-md"
              >
                <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${service.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1f2c28]">
                  {service.title}
                </h3>
                <p className="mt-2.5 text-[14px] leading-relaxed text-[#4e5c57]">
                  {service.description}
                </p>
              </motion.div>
            );
          })}
        </div>

        {/* Visual Editorial Strip */}
        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            {
              img: clinicImage,
              title: 'Preventive Care Planning',
              caption: 'Save, revisit, and share guideline-based screening checklists with consent.',
            },
            {
              img: riskImage,
              title: 'Transparent Wellness Factors',
              caption: 'Clear explanations showing which everyday habits shape each estimate.',
            },
            {
              img: anatomyImage,
              title: 'Head-to-Feet Body Literacy',
              caption: 'Explore interconnected organs, bones, and muscles at your own pace.',
            },
          ].map((card) => (
            <div
              key={card.title}
              className="overflow-hidden rounded-2xl border border-[#d9d5cc] bg-[#eae6dd]"
            >
              <img
                src={card.img}
                alt={card.title}
                className="h-44 w-full object-cover"
              />
              <div className="p-4">
                <h4 className="font-['Plus_Jakarta_Sans'] text-[15px] font-bold text-[#202d28]">
                  {card.title}
                </h4>
                <p className="mt-1 text-[13px] leading-relaxed text-[#4e5b56]">{card.caption}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Patient Healthcare Journey */}
      <section id="journey" className="border-y border-[#dad6cd] bg-[#e9efe9]">
        <div className="mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-24">
          <div className="max-w-2xl space-y-3">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[#285a4b]">
              Patient Healthcare Journey
            </div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-[30px] font-bold tracking-tight text-[#1a2823] sm:text-[36px]">
              From your first visit to ongoing preventive care.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {JOURNEY_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-[#c7d8cd] bg-[#f5f3ed] p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-['IBM_Plex_Mono'] text-[13px] font-semibold text-[#285a4b]">
                      STEP {item.step}
                    </span>
                    <Icon className="h-5 w-5 text-[#285a4b]" />
                  </div>
                  <h3 className="mt-4 font-['Plus_Jakarta_Sans'] text-[17px] font-bold text-[#1f2c27]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-[#4d5b56]">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Healthcare Benefits & Counters */}
      <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-[#d7d3c9] bg-[#f6f3ec] p-6"
            >
              <div className="font-['Plus_Jakarta_Sans'] text-[36px] font-bold tracking-tight text-[#285a4b]">
                <AnimatedCounter target={stat.value} suffix={stat.suffix} />
              </div>
              <div className="mt-1 text-[15px] font-semibold text-[#1f2c27]">{stat.label}</div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#52605b]">{stat.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Patient & Professional Onboarding */}
      <section className="border-y border-[#dad6cd] bg-[#ece8f2]">
        <div className="mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-24">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Patient Onboarding */}
            <div
              id="patients"
              className="flex flex-col justify-between rounded-3xl border border-[#e3cbbd] bg-[#f8efe9] p-8"
            >
              <div>
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#efd9cc] text-[#8c4b30]">
                  <Utensils className="h-5 w-5" />
                </div>
                <div className="mt-5 text-[12px] font-semibold uppercase tracking-wider text-[#8c4b30]">
                  For Patients &amp; Members
                </div>
                <h3 className="mt-2 font-['Plus_Jakarta_Sans'] text-[26px] font-bold text-[#2b201b]">
                  Stay proactive about your everyday health.
                </h3>
                <p className="mt-3 text-[15px] leading-relaxed text-[#57463e]">
                  Register your personal account to save preventive plans, build balanced nutrition and
                  exercise plans, track health history, and explore easy-to-read body education.
                </p>
                <ul className="mt-6 space-y-2.5 text-[14px] text-[#453832]">
                  {[
                    'Private health profile with allergies & emergency contacts',
                    '13 rule-based health assessments with clear explanations',
                    'Indian, South & North Indian diet plans, fitness & saved lists',
                    'Simple password recovery and longitudinal history export',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#8c4b30]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-8">
                <button
                  type="button"
                  onClick={() => onNavigate(ROLE_PORTALS.USER.path)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#8c4b30] px-5 py-3 text-[14px] font-semibold text-[#fbf7f4] transition-colors hover:bg-[#713b25]"
                >
                  Open Patient Portal
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Healthcare Professional Onboarding */}
            <div
              id="professionals"
              className="flex flex-col justify-between rounded-3xl border border-[#cfc6e3] bg-[#f4f1fa] p-8"
            >
              <div>
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#e3daf1] text-[#52437d]">
                  <Stethoscope className="h-5 w-5" />
                </div>
                <div className="mt-5 text-[12px] font-semibold uppercase tracking-wider text-[#52437d]">
                  For Healthcare Professionals
                </div>
                <h3 className="mt-2 font-['Plus_Jakarta_Sans'] text-[26px] font-bold text-[#251f36]">
                  Verified access to clinical education tools.
                </h3>
                <p className="mt-3 text-[15px] leading-relaxed text-[#4f4663]">
                  Submit your license number, specialty, and institution during registration. Once
                  reviewed and approved by an administrator, your professional portal unlocks.
                </p>
                <ul className="mt-6 space-y-2.5 text-[14px] text-[#3d354f]">
                  {[
                    'Administrator-verified clinician credential onboarding',
                    'Consent-based Chat with Patients and shared preventive plans',
                    'Referenced clinical information assistant & medication library',
                    'Full-body 3D anatomy atlas suited for patient education',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#52437d]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-8">
                <button
                  type="button"
                  onClick={() => onNavigate(ROLE_PORTALS.HEALTHCARE_PROFESSIONAL.path)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#52437d] px-5 py-3 text-[14px] font-semibold text-[#f8f6fc] transition-colors hover:bg-[#413564]"
                >
                  Professional Sign In / Apply
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Safety & Privacy Commitment */}
      <section id="safety" className="mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-24">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5 overflow-hidden rounded-3xl border border-[#d6d1c6] bg-[#e8e4db]">
            <img
              src={clinicImage}
              alt="Calm healthcare clinic reception area reflecting patient privacy and careful governance"
              className="h-72 w-full object-cover lg:h-80"
            />
          </div>
          <div className="lg:col-span-7 space-y-4">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[#285a4b]">
              Safety &amp; Privacy Commitment
            </div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-[28px] font-bold tracking-tight text-[#1c2824] sm:text-[34px]">
              Built with clear boundaries and honest health communication.
            </h2>
            <p className="text-[15px] leading-relaxed text-[#4b5954]">
              MediVision AI enforces strict separation between patient, healthcare professional,
              and administrator accounts. Private clinical messages remain participant-only,
              preventive checklists cite recognized public guidelines, and every estimate clearly
              states its non-diagnostic educational purpose.
            </p>
            <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
              {[
                'Role-isolated sign-in portals',
                'Administrator review for professionals',
                'Transparent non-diagnostic disclaimers',
                'Complete activity logging for governance',
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2.5 rounded-xl border border-[#d3ded6] bg-[#e6efe9] px-4 py-3 text-[13px] font-semibold text-[#244e41]"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  {item}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* General Healthcare Inquiry Form */}
      <section id="contact" className="border-t border-[#d9d5cc] bg-[#e7ecee]">
        <div className="mx-auto max-w-4xl px-5 py-16 lg:px-8 lg:py-20">
          <div className="text-center space-y-2.5">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[#2d587c]">
              Contact Support
            </div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-[28px] font-bold tracking-tight text-[#1d2c36] sm:text-[34px]">
              General Healthcare Inquiry
            </h2>
            <p className="mx-auto max-w-xl text-[15px] text-[#4c5b66]">
              Have a question about patient onboarding, professional verification, or accessibility?
              Send a message below. For urgent medical concerns, contact local emergency services.
            </p>
          </div>

          <form
            onSubmit={handleInquiry}
            className="mt-8 rounded-3xl border border-[#cdd7dd] bg-[#f6f5f0] p-6 sm:p-8 space-y-4"
          >
            {submitted && (
              <div className="rounded-xl border border-[#bfd4e6] bg-[#e2edf6] px-4 py-3 text-[14px] font-medium text-[#224766]">
                This inquiry form is an informational preview and does not store or transmit messages to a server.
                Please sign in to your Patient or Healthcare Professional portal to contact your care team, or reach your platform administrator directly.
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[#2e3d47]">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-xl border border-[#c9cfd4] bg-[#fbfaf6] px-3.5 py-2.5 text-[14px] text-[#1f2c33] focus:border-[#2d587c] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[#2e3d47]">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-[#c9cfd4] bg-[#fbfaf6] px-3.5 py-2.5 text-[14px] text-[#1f2c33] focus:border-[#2d587c] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-[#2e3d47]">
                Topic
              </label>
              <select
                value={contactTopic}
                onChange={(e) => setContactTopic(e.target.value)}
                className="w-full rounded-xl border border-[#c9cfd4] bg-[#fbfaf6] px-3.5 py-2.5 text-[14px] text-[#1f2c33] focus:border-[#2d587c] focus:outline-none"
              >
                <option>Patient Support</option>
                <option>Healthcare Professional Verification</option>
                <option>Privacy &amp; Account Access</option>
                <option>General Feedback</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-[#2e3d47]">
                Message
              </label>
              <textarea
                rows={4}
                required
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder="How can our support team assist you?"
                className="w-full rounded-xl border border-[#c9cfd4] bg-[#fbfaf6] px-3.5 py-2.5 text-[14px] text-[#1f2c33] focus:border-[#2d587c] focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-[#2d587c] px-5 py-2.5 text-[14px] font-semibold text-[#f7f9fb] transition-colors hover:bg-[#224561]"
              >
                Send Inquiry
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
