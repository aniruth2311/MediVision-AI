import React, { useEffect, useState } from 'react';
import { Bookmark, Dumbbell, ShieldAlert, Trash2 } from 'lucide-react';
import { NumericInput } from '../../components/NumericInput';
import { parseNumericField } from '../../lib/numericInput';
import { useAuth } from '../../context/AuthContext';
import type {
  EquipmentOption,
  ExerciseGoal,
  ExercisePlanOutput,
  FitnessLevel,
  RecommendedExercise,
} from '../../lib/wellnessPlans';

interface SavedExerciseItem {
  id: string;
  name: string;
  goal: string;
  fitnessLevel: string;
  intensity: string;
  duration: string;
  frequency: string;
  instructions: string;
  precautions: string;
  recoveryGuidance: string;
  equipment: string;
  createdAt: string;
}

export function FitnessModule() {
  const { token } = useAuth();
  const [goal, setGoal] = useState<ExerciseGoal>('cardio');
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel>('beginner');
  const [equipment, setEquipment] = useState<EquipmentOption>('none');
  const [medicalConditions, setMedicalConditions] = useState('');
  const [injuries, setInjuries] = useState('');
  const [mobilityRestrictions, setMobilityRestrictions] = useState('');
  const [minutesPerSession, setMinutesPerSession] = useState('25');
  const [daysPerWeek, setDaysPerWeek] = useState('4');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [plan, setPlan] = useState<ExercisePlanOutput | null>(null);
  const [savedExercises, setSavedExercises] = useState<SavedExerciseItem[]>([]);

  useEffect(() => {
    if (!token) return;
    fetch('/api/fitness/saved', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: SavedExerciseItem[] } | null) => {
        if (d?.items) setSavedExercises(d.items);
      })
      .catch(() => {});
  }, [token]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const parsedMins = parseNumericField(minutesPerSession, {
      label: 'Minutes / Session',
      min: 5,
      max: 180,
      integer: true,
      required: true,
    });
    if (!parsedMins.ok || parsedMins.value === undefined) {
      setError(parsedMins.ok ? 'Minutes / Session is required.' : parsedMins.error);
      return;
    }
    const parsedDays = parseNumericField(daysPerWeek, {
      label: 'Days per Week',
      min: 1,
      max: 7,
      integer: true,
      required: true,
    });
    if (!parsedDays.ok || parsedDays.value === undefined) {
      setError(parsedDays.ok ? 'Days per Week is required.' : parsedDays.error);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/fitness/recommend', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          goal,
          fitnessLevel,
          equipment,
          medicalConditions: medicalConditions.trim() || undefined,
          injuries: injuries.trim() || undefined,
          mobilityRestrictions: mobilityRestrictions.trim() || undefined,
          minutesPerSession: parsedMins.value,
          daysPerWeek: parsedDays.value,
        }),
      });
      const data = (await res.json()) as { plan?: ExercisePlanOutput; error?: string };
      if (!res.ok || !data.plan) {
        setError(data.error || 'Could not generate exercise recommendations.');
        return;
      }
      setPlan(data.plan);
    } catch {
      setError('Unable to reach the fitness recommendation service.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveExercise = async (ex: RecommendedExercise) => {
    if (!token) return;
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/fitness/saved', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(ex),
      });
      const data = (await res.json()) as { items?: SavedExerciseItem[]; error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not save exercise.');
        return;
      }
      if (data.items) setSavedExercises(data.items);
      setNotice(`Saved "${ex.name}" to your personal exercise list.`);
    } catch {
      setError('Unable to save exercise right now.');
    }
  };

  const handleDeleteSaved = async (id: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/fitness/saved/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { items?: SavedExerciseItem[] };
      if (res.ok && data.items) setSavedExercises(data.items);
    } catch {
      // Ignore transient error
    }
  };

  const inputCls =
    'w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px] text-[#1f2c27] focus:border-[#285a4b] focus:outline-none';
  const labelCls = 'mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#495954]';

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#c6dace] bg-[#e6f0ea] px-5 py-4">
        <div className="flex items-center gap-2 text-[#1e4b3d]">
          <Dumbbell className="h-5 w-5" />
          <h2 className="font-['Plus_Jakarta_Sans'] text-[17px] font-bold">
            Personalized Exercise Recommendations
          </h2>
        </div>
        <p className="mt-1 text-[12px] text-[#2c594b]">
          Tailored to your goal, fitness level, equipment, medical conditions, injuries, and
          mobility needs — complete with instructions, precautions, and recovery guidance.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 space-y-4 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Goal</label>
              <select value={goal} onChange={(e) => setGoal(e.target.value as ExerciseGoal)} className={inputCls}>
                <option value="cardio">Cardio Endurance</option>
                <option value="weight_management">Weight Management</option>
                <option value="strength">Functional Strength</option>
                <option value="mobility">Mobility & Joints</option>
                <option value="stress_relief">Stress Relief</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Fitness Level</label>
              <select value={fitnessLevel} onChange={(e) => setFitnessLevel(e.target.value as FitnessLevel)} className={inputCls}>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Equipment</label>
              <select value={equipment} onChange={(e) => setEquipment(e.target.value as EquipmentOption)} className={inputCls}>
                <option value="none">No Equipment</option>
                <option value="minimal">Minimal (Bands / Dumbbells)</option>
                <option value="gym">Gym Access</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Minutes / Session</label>
              <NumericInput
                value={minutesPerSession}
                onValueChange={setMinutesPerSession}
                placeholder="5-180"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>Days per Week (1–7)</label>
            <NumericInput
              value={daysPerWeek}
              onValueChange={setDaysPerWeek}
              placeholder="1-7"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Medical Conditions (optional)</label>
            <input
              type="text"
              value={medicalConditions}
              onChange={(e) => setMedicalConditions(e.target.value)}
              placeholder="e.g., hypertension, diabetes, asthma, heart condition"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Injuries (optional)</label>
            <input
              type="text"
              value={injuries}
              onChange={(e) => setInjuries(e.target.value)}
              placeholder="e.g., knee pain, lower back strain, shoulder tendonitis"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Mobility Restrictions (optional)</label>
            <input
              type="text"
              value={mobilityRestrictions}
              onChange={(e) => setMobilityRestrictions(e.target.value)}
              placeholder="e.g., seated only, balance caution, arthritis"
              className={inputCls}
            />
          </div>

          {error && (
            <div className="rounded-xl border border-[#e3bdb1] bg-[#f6e5df] px-3 py-2 text-[12px] text-[#833d26]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#285a4b] py-2.5 text-[14px] font-semibold text-white hover:bg-[#1e463a] disabled:opacity-60"
          >
            {loading ? 'Generating Plan...' : 'Generate Personalized Exercises'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-5">
          {notice && (
            <div className="rounded-xl border border-[#b7d6c5] bg-[#e3f1e9] px-4 py-2.5 text-[13px] text-[#1f5140]">
              {notice}
            </div>
          )}

          {plan ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-2">
                <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                  {plan.summary}
                </h3>
                {plan.safetyBanner && (
                  <div className="flex items-start gap-2 rounded-xl border border-[#e3d2a4] bg-[#f7efd7] p-3 text-[12px] text-[#664f16]">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{plan.safetyBanner}</span>
                  </div>
                )}
              </div>

              {plan.exercises.map((ex) => (
                <div key={ex.name} className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                        {ex.name}
                      </h4>
                      <div className="mt-1 flex flex-wrap gap-2 text-[11px] font-semibold text-[#285a4b]">
                        <span className="rounded-md bg-[#e3efe8] px-2 py-0.5">{ex.intensity}</span>
                        <span className="rounded-md bg-[#e3edf6] px-2 py-0.5 text-[#2b567a]">{ex.duration}</span>
                        <span className="rounded-md bg-[#eee8f6] px-2 py-0.5 text-[#4c3d75]">{ex.frequency}</span>
                        <span className="rounded-md bg-[#f2eee6] px-2 py-0.5 text-[#4b5a55]">{ex.equipment}</span>
                      </div>
                    </div>
                    {token && (
                      <button
                        type="button"
                        onClick={() => void handleSaveExercise(ex)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#b7d6c5] bg-[#e2efe7] px-3 py-1.5 text-[12px] font-semibold text-[#1e4f3f] hover:bg-[#d3e6db]"
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                        Save
                      </button>
                    )}
                  </div>
                  <p className="text-[13px] leading-relaxed text-[#2c3b36]">
                    <strong>Instructions:</strong> {ex.instructions}
                  </p>
                  <p className="text-[12px] text-[#7a4b2a]">
                    <strong>Precautions:</strong> {ex.precautions}
                  </p>
                  <p className="text-[12px] text-[#355a4d]">
                    <strong>Recovery:</strong> {ex.recoveryGuidance}
                  </p>
                </div>
              ))}

              <div className="rounded-xl border border-[#d6d2c8] bg-[#f1ede4] px-4 py-3 text-[12px] text-[#45534e]">
                <strong>Recovery Guidance:</strong> {plan.recoveryNote}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-8 text-center">
              <Dumbbell className="mx-auto h-9 w-9 text-[#285a4b]" />
              <h3 className="mt-3 font-['Plus_Jakarta_Sans'] text-[17px] font-bold text-[#1f2c27]">
                Build Your Exercise Recommendations
              </h3>
              <p className="mt-1 text-[13px] text-[#55635e]">
                Fill in your goal, equipment, and any injuries or mobility precautions to receive
                filtered exercise recommendations you can save privately.
              </p>
            </div>
          )}

          {/* Persistent Saved Exercises */}
          <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-3">
            <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
              Saved Exercises ({savedExercises.length})
            </h3>
            {savedExercises.length === 0 ? (
              <p className="text-[13px] text-[#5e6c67]">
                No saved exercises yet. Generate a recommendation and click “Save” to keep it in your list.
              </p>
            ) : (
              <div className="space-y-2.5">
                {savedExercises.map((ex) => (
                  <div key={ex.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#dedad1] bg-[#fbfaf6] p-3.5">
                    <div className="space-y-1 flex-1 min-w-[200px]">
                      <div className="text-[14px] font-bold text-[#1f2c27]">{ex.name}</div>
                      <div className="text-[12px] text-[#4e5d58]">
                        {ex.intensity} · {ex.duration} · {ex.frequency}
                      </div>
                      <div className="text-[12px] text-[#35443f]">{ex.instructions}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSaved(ex.id)}
                      aria-label="Remove saved exercise"
                      className="rounded-lg border border-[#e3bdb1] bg-[#f7e7e2] p-1.5 text-[#833d26] hover:bg-[#f0d6ce]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
