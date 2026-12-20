import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CalendarHeart,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  HeartPulse,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Syringe,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type {
  GeneratedPreventivePlan,
  PreventivePlanInput,
  ScreeningCountry,
  ScreeningRecommendation,
  ScreeningSex,
  SmokingStatus,
} from '../../lib/preventivePlanner';
import { getAnalyticsVisitorHeaders } from '../../lib/trackEvent';
import { NumericInput } from '../../components/NumericInput';
import { parseNumericField } from '../../lib/numericInput';

interface ProfessionalNote {
  id: string;
  authorUid: string;
  authorName: string;
  note: string;
  createdAt: string;
}

interface SavedPreventivePlan {
  id: string;
  input: PreventivePlanInput;
  plan: GeneratedPreventivePlan;
  professionalNotes: ProfessionalNote[];
  createdAt: string;
  updatedAt: string;
}

const COUNTRY_OPTIONS: { value: ScreeningCountry; label: string }[] = [
  { value: 'IN', label: 'India (MoHFW / ICMR / WHO)' },
  { value: 'US', label: 'United States (USPSTF / CDC)' },
  { value: 'UK', label: 'United Kingdom (NHS / UKNSC)' },
  { value: 'GLOBAL', label: 'Global Reference (WHO / CDC)' },
];

export function PreventiveCareModule() {
  const { user, token } = useAuth();

  const [age, setAge] = useState<string>('34');
  const [sex, setSex] = useState<ScreeningSex>('unspecified');
  const [country, setCountry] = useState<ScreeningCountry>('IN');
  const [existingConditions, setExistingConditions] = useState('');
  const [familyHistory, setFamilyHistory] = useState('');
  const [smokingStatus, setSmokingStatus] = useState<SmokingStatus>('never');
  const [packYears, setPackYears] = useState('');
  const [previousScreenings, setPreviousScreenings] = useState('');
  const [riskFactors, setRiskFactors] = useState('');

  const [plan, setPlan] = useState<GeneratedPreventivePlan | null>(null);
  const [savedPlans, setSavedPlans] = useState<SavedPreventivePlan[]>([]);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [activeNotes, setActiveNotes] = useState<ProfessionalNote[]>([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSaved = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/preventive/saved', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { items?: SavedPreventivePlan[] };
        setSavedPlans(data.items ?? []);
      }
    } catch {
      // Non-fatal
    }
  }, [token]);

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  const buildPayload = (): PreventivePlanInput | null => {
    const parsedAge = parseNumericField(age, {
      label: 'Age',
      min: 1,
      max: 110,
      integer: true,
      required: true,
    });
    if (!parsedAge.ok || parsedAge.value === undefined) {
      setError(parsedAge.ok ? 'Please enter a valid age between 1 and 110.' : parsedAge.error);
      return null;
    }
    const payload: PreventivePlanInput = {
      age: parsedAge.value,
      sex,
      country,
      existingConditions: existingConditions.trim() || undefined,
      familyHistory: familyHistory.trim() || undefined,
      smokingStatus,
      previousScreenings: previousScreenings.trim() || undefined,
      riskFactors: riskFactors.trim() || undefined,
    };
    if ((smokingStatus === 'current' || smokingStatus === 'former') && packYears.trim() !== '') {
      const parsedPackYears = parseNumericField(packYears, {
        label: 'Pack-Years',
        min: 0,
        max: 150,
        required: false,
      });
      if (!parsedPackYears.ok) {
        setError(parsedPackYears.error);
        return null;
      }
      if (parsedPackYears.value !== undefined) {
        payload.packYears = parsedPackYears.value;
      }
    }
    return payload;
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const payload = buildPayload();
    if (!payload) return;
    setLoading(true);
    try {
      const res = await fetch('/api/preventive/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...getAnalyticsVisitorHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { plan?: GeneratedPreventivePlan; error?: string };
      if (!res.ok || !data.plan) {
        setError(data.error || 'Could not generate preventive care plan.');
        return;
      }
      setPlan(data.plan);
      if (!editingPlanId) setActiveNotes([]);
      setNotice('Guideline-grounded preventive care plan generated. Review each item with your doctor.');
    } catch {
      setError('Unable to reach the preventive planner service right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!token) {
      setError('Sign in to save preventive care plans to your private Health History.');
      return;
    }
    const payload = buildPayload();
    if (!payload) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const url = editingPlanId
        ? `/api/preventive/saved/${encodeURIComponent(editingPlanId)}`
        : '/api/preventive/saved';
      const method = editingPlanId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        item?: SavedPreventivePlan;
        items?: SavedPreventivePlan[];
        error?: string;
      };
      if (!res.ok || !data.item) {
        setError(data.error || 'Could not save preventive plan.');
        return;
      }
      setSavedPlans(data.items ?? []);
      setPlan(data.item.plan);
      setEditingPlanId(data.item.id);
      setActiveNotes(data.item.professionalNotes ?? []);
      setNotice(editingPlanId ? 'Preventive plan updated and saved.' : 'Preventive plan saved to your Health History.');
    } catch {
      setError('Could not save plan right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/preventive/saved/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { items?: SavedPreventivePlan[] };
        setSavedPlans(data.items ?? []);
        if (editingPlanId === id) {
          setEditingPlanId(null);
          setActiveNotes([]);
        }
        setNotice('Saved preventive plan removed.');
      }
    } catch {
      setError('Failed to remove saved plan.');
    }
  };

  const reopenPlan = (saved: SavedPreventivePlan) => {
    setAge(String(saved.input.age));
    setSex(saved.input.sex);
    setCountry(saved.input.country);
    setExistingConditions(saved.input.existingConditions ?? '');
    setFamilyHistory(saved.input.familyHistory ?? '');
    setSmokingStatus(saved.input.smokingStatus);
    setPackYears(typeof saved.input.packYears === 'number' ? String(saved.input.packYears) : '');
    setPreviousScreenings(saved.input.previousScreenings ?? '');
    setRiskFactors(saved.input.riskFactors ?? '');
    setPlan(saved.plan);
    setEditingPlanId(saved.id);
    setActiveNotes(saved.professionalNotes ?? []);
    setError(null);
    setNotice(`Opened saved plan: ${saved.plan.title}`);
  };

  const resetForm = () => {
    setEditingPlanId(null);
    setActiveNotes([]);
    setPlan(null);
    setNotice(null);
    setError(null);
  };

  const eligibilityBadge = (status: ScreeningRecommendation['eligibilityStatus']) => {
    if (status === 'recommended_to_discuss') {
      return 'bg-[#dcebe2] text-[#1f5041] border-[#bcd6c6]';
    }
    if (status === 'needs_more_info') {
      return 'bg-[#f6efd9] text-[#6d5318] border-[#e2cf9e]';
    }
    return 'bg-[#e3edf6] text-[#265073] border-[#c3d5e6]';
  };

  const eligibilityLabel = (status: ScreeningRecommendation['eligibilityStatus']) => {
    if (status === 'recommended_to_discuss') return 'Discuss with Doctor';
    if (status === 'needs_more_info') return 'More Info Needed';
    return 'Conditional / Risk-Based';
  };

  return (
    <div className="space-y-6">
      {/* Intro Banner */}
      <div className="rounded-2xl border border-[#c6dbd0] bg-[#e3efe8] p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-[#245646]">
            <CalendarHeart className="h-4 w-4" />
            Preventive Healthcare &amp; Screening Planner
          </div>
          <h2 className="font-['Plus_Jakarta_Sans'] text-[20px] font-bold text-[#1c332b]">
            Authoritative, age- and country-grounded preventive checklists
          </h2>
          <p className="text-[13px] leading-relaxed text-[#355449]">
            Build a personalized discussion checklist covering routine checkups, blood pressure,
            diabetes, cardiovascular risk, guideline-gated cancer screenings, eye/dental, bone, and
            adult immunization topics using public MoHFW/ICMR, WHO, CDC, USPSTF, and NHS guidance.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#b4cfc0] bg-[#f4faf6] px-3 py-1.5 text-[12px] font-semibold text-[#225142]">
          <ShieldCheck className="h-4 w-4" />
          Non-Diagnostic Checklist
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#e3bdb1] bg-[#f6e5df] px-4 py-2.5 text-[13px] text-[#833d26]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-[#b7d6c5] bg-[#e3f1e9] px-4 py-2.5 text-[13px] text-[#1f5140]">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Intake Form */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-4 h-fit"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
              {editingPlanId ? 'Edit Saved Preventive Profile' : 'Your Preventive Intake'}
            </h3>
            {editingPlanId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-[12px] font-semibold text-[#285a4b] underline"
              >
                New Plan
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prev-age" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#4e5d57]">
                Age (years) *
              </label>
              <NumericInput
                id="prev-age"
                value={age}
                onValueChange={setAge}
                placeholder="1-110"
                className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <label htmlFor="prev-sex" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#4e5d57]">
                Biological Sex
              </label>
              <select
                id="prev-sex"
                value={sex}
                onChange={(e) => setSex(e.target.value as ScreeningSex)}
                className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
              >
                <option value="unspecified">Prefer not to say</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="intersex_or_other">Intersex / Other</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="prev-country" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#4e5d57]">
              Guideline Country / Region
            </label>
            <select
              id="prev-country"
              value={country}
              onChange={(e) => setCountry(e.target.value as ScreeningCountry)}
              className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
            >
              {COUNTRY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prev-smoke" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#4e5d57]">
                Tobacco / Smoking
              </label>
              <select
                id="prev-smoke"
                value={smokingStatus}
                onChange={(e) => setSmokingStatus(e.target.value as SmokingStatus)}
                className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
              >
                <option value="never">Never smoked</option>
                <option value="former">Former smoker</option>
                <option value="current">Current smoker</option>
              </select>
            </div>
            {(smokingStatus === 'current' || smokingStatus === 'former') && (
              <div>
                <label htmlFor="prev-packyears" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#4e5d57]">
                  Pack-Years (optional)
                </label>
                <NumericInput
                  id="prev-packyears"
                  allowDecimal
                  value={packYears}
                  onValueChange={setPackYears}
                  placeholder="e.g. 15"
                  className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
                />
              </div>
            )}
          </div>

          <div>
            <label htmlFor="prev-conditions" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#4e5d57]">
              Existing Conditions (optional)
            </label>
            <input
              id="prev-conditions"
              type="text"
              value={existingConditions}
              onChange={(e) => setExistingConditions(e.target.value)}
              placeholder="e.g. hypertension, PCOS, high cholesterol"
              className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
            />
          </div>

          <div>
            <label htmlFor="prev-family" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#4e5d57]">
              Family History (optional)
            </label>
            <input
              id="prev-family"
              type="text"
              value={familyHistory}
              onChange={(e) => setFamilyHistory(e.target.value)}
              placeholder="e.g. diabetes, heart disease, colon or breast cancer"
              className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
            />
          </div>

          <div>
            <label htmlFor="prev-screenings" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#4e5d57]">
              Previous Screenings &amp; Dates (optional)
            </label>
            <textarea
              id="prev-screenings"
              rows={2}
              value={previousScreenings}
              onChange={(e) => setPreviousScreenings(e.target.value)}
              placeholder="e.g. HbA1c in 2025, BP check last month"
              className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
            />
          </div>

          <div>
            <label htmlFor="prev-risks" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#4e5d57]">
              Additional Risk Factors (optional)
            </label>
            <input
              id="prev-risks"
              type="text"
              value={riskFactors}
              onChange={(e) => setRiskFactors(e.target.value)}
              placeholder="e.g. overweight, steroid use, chewing tobacco"
              className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#285a4b] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#1e463a] disabled:opacity-60"
            >
              {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
              {loading ? 'Generating...' : 'Generate Preventive Plan'}
            </button>
            {user && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#b4cfc0] bg-[#e3efe8] px-4 py-2.5 text-[13px] font-semibold text-[#1f5041] hover:bg-[#d5e7dc] disabled:opacity-60"
              >
                <BookmarkCheck className="h-4 w-4" />
                {editingPlanId ? 'Update Saved' : 'Save Plan'}
              </button>
            )}
          </div>
        </form>

        {/* Results Panel */}
        <section className="lg:col-span-7 space-y-5">
          {!plan ? (
            <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-8 text-center space-y-3">
              <HeartPulse className="mx-auto h-10 w-10 text-[#285a4b]" />
              <h3 className="font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1f2c27]">
                Ready to build your preventive checklist
              </h3>
              <p className="mx-auto max-w-md text-[13px] text-[#55645e]">
                Enter your age, country guideline, and optional history on the left. You can save,
                update, revisit, and (if you consent in Chat with Doctor) share your plan with an
                approved healthcare professional.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[#285a4b]">
                      {plan.countryLabel}
                    </div>
                    <h3 className="font-['Plus_Jakarta_Sans'] text-[20px] font-bold text-[#1f2c27]">
                      {plan.title}
                    </h3>
                  </div>
                  <span className="font-['IBM_Plex_Mono'] text-[11px] text-[#5a6964]">
                    {plan.recommendations.length} discussion items
                  </span>
                </div>
                <p className="text-[13px] leading-relaxed text-[#4b5954]">{plan.summary}</p>
              </div>

              {plan.insufficientInfoWarnings.length > 0 && (
                <div className="rounded-2xl border border-[#e3d2a4] bg-[#f6efd9] p-4 space-y-1.5 text-[13px] text-[#5e4613]">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Missing Details to Confirm With Your Doctor
                  </div>
                  <ul className="list-disc pl-5 space-y-1 text-[12px]">
                    {plan.insufficientInfoWarnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activeNotes.length > 0 && (
                <div className="rounded-2xl border border-[#c5d7e8] bg-[#e5eef6] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[13px] font-bold text-[#224766]">
                    <Stethoscope className="h-4 w-4" />
                    Consented Healthcare Professional Review Notes
                  </div>
                  {activeNotes.map((n) => (
                    <div key={n.id} className="rounded-xl border border-[#c5d7e8] bg-[#f6f9fc] p-3 text-[13px] text-[#1f3b54]">
                      <div className="flex items-center justify-between text-[11px] text-[#456782]">
                        <span className="font-semibold">{n.authorName}</span>
                        <span>{new Date(n.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap">{n.note}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Recommendation Cards */}
              <div className="space-y-3">
                {plan.recommendations.map((rec) => (
                  <article
                    key={rec.id}
                    className="rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef] p-5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#52437d]">
                          {rec.category}
                        </span>
                        <h4 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                          {rec.service}
                        </h4>
                      </div>
                      <span
                        className={`rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${eligibilityBadge(rec.eligibilityStatus)}`}
                      >
                        {eligibilityLabel(rec.eligibilityStatus)}
                      </span>
                    </div>

                    <p className="text-[13px] text-[#33423d]">{rec.relevance}</p>
                    <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#e2ded5] bg-[#f1ede4] p-3 text-[12px] text-[#3d4c46] sm:grid-cols-2">
                      <div>
                        <strong className="text-[#1f2c27]">Criteria:</strong> {rec.eligibilityCriteria}
                      </div>
                      <div>
                        <strong className="text-[#1f2c27]">Suggested timing:</strong> {rec.suggestedTiming}
                      </div>
                      <div>
                        <strong className="text-[#1f2c27]">Limitations:</strong> {rec.limitations}
                      </div>
                      <div>
                        <strong className="text-[#1f2c27]">Consult doctor:</strong> {rec.whenToConsultDoctor}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#55645e]">
                      <span>
                        Guideline date: <strong>{rec.guidelineDate}</strong>
                      </span>
                      <a
                        href={rec.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#2d587c] hover:underline"
                      >
                        {rec.source} <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </article>
                ))}
              </div>

              {/* Measurements, Vaccines, Lifestyle, Questions */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-[#c6dbd0] bg-[#eaf3ee] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[13px] font-bold text-[#1f4d3e]">
                    <CheckCircle2 className="h-4 w-4" /> Measurements to Monitor
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[12px] text-[#2f4d43]">
                    {plan.measurementsToMonitor.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl border border-[#d1c7e4] bg-[#f1ecf8] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[13px] font-bold text-[#463670]">
                    <Syringe className="h-4 w-4" /> Vaccination Review Topics
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[12px] text-[#43395d]">
                    {plan.vaccinationTopics.map((v) => (
                      <li key={v}>{v}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl border border-[#dfd4b8] bg-[#f5f0e2] p-4 space-y-2">
                  <div className="text-[13px] font-bold text-[#5e4c1d]">Lifestyle, Nutrition &amp; Activity</div>
                  <ul className="list-disc pl-4 space-y-1 text-[12px] text-[#524523]">
                    {[...plan.lifestyleSuggestions, ...plan.nutritionAndActivityGuidance].map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl border border-[#c5d7e8] bg-[#e9f0f7] p-4 space-y-2">
                  <div className="text-[13px] font-bold text-[#224766]">Questions for Your Doctor</div>
                  <ul className="list-disc pl-4 space-y-1 text-[12px] text-[#2f4e69]">
                    {plan.questionsForDoctor.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="rounded-2xl border border-[#e3bdb1] bg-[#f8e9e4] p-4 space-y-1.5 text-[12px] text-[#78311b]">
                <div className="flex items-center gap-2 font-bold">
                  <PhoneCall className="h-4 w-4" /> Emergency &amp; Escalation Guidance
                </div>
                {plan.medicalEscalation.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                <p className="pt-1 text-[11px] opacity-90">{plan.disclaimer}</p>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Saved Preventive Plans History */}
      {user && (
        <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-['Plus_Jakarta_Sans'] text-[17px] font-bold text-[#1f2c27]">
                Saved Preventive Care Plans ({savedPlans.length})
              </h3>
              <p className="text-[12px] text-[#56655f]">
                Private to your account unless you explicitly check “Preventive Care Plans” inside Chat with Doctor.
              </p>
            </div>
          </div>

          {savedPlans.length === 0 ? (
            <p className="text-[13px] text-[#5a6964]">
              No saved preventive plans yet. Generate a plan above and click “Save Plan” to keep it in your timeline.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {savedPlans.map((s) => (
                <div
                  key={s.id}
                  className={`rounded-xl border p-4 space-y-2 ${
                    editingPlanId === s.id
                      ? 'border-[#285a4b] bg-[#e3efe8]'
                      : 'border-[#dedad1] bg-[#fbfaf6]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-['Plus_Jakarta_Sans'] text-[14px] font-bold text-[#1f2c27]">
                        {s.plan.title}
                      </div>
                      <div className="text-[11px] text-[#5a6964]">
                        {s.plan.recommendations.length} topics · Updated {new Date(s.updatedAt).toLocaleDateString()}
                        {s.professionalNotes?.length ? ` · ${s.professionalNotes.length} clinician note(s)` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => reopenPlan(s)}
                        className="rounded-lg bg-[#285a4b] px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(s.id)}
                        aria-label={`Delete ${s.plan.title}`}
                        className="rounded-lg border border-[#e0c0b5] bg-[#f6e7e2] p-1 text-[#863f2a]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
