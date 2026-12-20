import React, { useEffect, useState } from 'react';
import { Bookmark, Trash2, UtensilsCrossed } from 'lucide-react';
import { NumericInput } from '../../components/NumericInput';
import { parseNumericField } from '../../lib/numericInput';
import { useAuth } from '../../context/AuthContext';
import type {
  DietPreference,
  GeneratedDietPlan,
  NutritionGoal,
  RegionCuisine,
} from '../../lib/wellnessPlans';

interface SavedDietPlanItem {
  id: string;
  title: string;
  regionStyle: string;
  preference: string;
  goal: string;
  estimatedCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  meals: { mealTime: string; title: string; items: string[]; estimatedKcal: number; proteinG: number }[];
  notes: string[];
  allergiesAvoided: string;
  conditionsConsidered: string;
  createdAt: string;
}

export function NutritionModule() {
  const { token } = useAuth();
  const [sex, setSex] = useState<'female' | 'male'>('female');
  const [age, setAge] = useState('32');
  const [heightCm, setHeightCm] = useState('165');
  const [weightKg, setWeightKg] = useState('64');
  const [activityLevel, setActivityLevel] = useState<'sedentary' | 'light' | 'moderate' | 'active'>('light');
  const [regionStyle, setRegionStyle] = useState<RegionCuisine>('south_indian');
  const [preference, setPreference] = useState<DietPreference>('vegetarian');
  const [goal, setGoal] = useState<NutritionGoal>('metabolic_balance');
  const [allergies, setAllergies] = useState('');
  const [healthConditions, setHealthConditions] = useState('');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [plan, setPlan] = useState<GeneratedDietPlan | null>(null);
  const [savedPlans, setSavedPlans] = useState<SavedDietPlanItem[]>([]);
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    fetch('/api/nutrition/saved', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: SavedDietPlanItem[] } | null) => {
        if (d?.items) setSavedPlans(d.items);
      })
      .catch(() => {});
  }, [token]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const parsedAge = parseNumericField(age, { label: 'Age', min: 18, max: 100, integer: true, required: true });
    if (!parsedAge.ok || parsedAge.value === undefined) {
      setError(parsedAge.ok ? 'Age is required.' : parsedAge.error);
      return;
    }
    const parsedHeight = parseNumericField(heightCm, { label: 'Height (cm)', min: 120, max: 230, required: true });
    if (!parsedHeight.ok || parsedHeight.value === undefined) {
      setError(parsedHeight.ok ? 'Height (cm) is required.' : parsedHeight.error);
      return;
    }
    const parsedWeight = parseNumericField(weightKg, { label: 'Weight (kg)', min: 30, max: 220, required: true });
    if (!parsedWeight.ok || parsedWeight.value === undefined) {
      setError(parsedWeight.ok ? 'Weight (kg) is required.' : parsedWeight.error);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/nutrition/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          sex,
          age: parsedAge.value,
          heightCm: parsedHeight.value,
          weightKg: parsedWeight.value,
          activityLevel,
          regionStyle,
          preference,
          goal,
          allergies: allergies.trim() || undefined,
          healthConditions: healthConditions.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { plan?: GeneratedDietPlan; error?: string };
      if (!res.ok || !data.plan) {
        setError(data.error || 'Could not generate dietary plan.');
        return;
      }
      setPlan(data.plan);
    } catch {
      setError('Unable to reach the nutrition planner service.');
    } finally {
      setLoading(false);
    }
  };

  const handleSavePlan = async () => {
    if (!plan || !token) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/nutrition/saved', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: plan.title,
          regionStyle: plan.regionStyle,
          preference: plan.preference,
          goal: plan.goal,
          estimatedCalories: plan.estimatedCalories,
          proteinG: plan.proteinG,
          carbsG: plan.carbsG,
          fatG: plan.fatG,
          fiberG: plan.fiberG,
          meals: plan.meals,
          notes: plan.notes,
          allergiesAvoided: plan.allergiesAvoided,
          conditionsConsidered: plan.conditionsConsidered,
        }),
      });
      const data = (await res.json()) as { items?: SavedDietPlanItem[]; error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not save dietary plan.');
        return;
      }
      if (data.items) setSavedPlans(data.items);
      setNotice('Dietary plan saved privately to your account.');
    } catch {
      setError('Unable to save dietary plan right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSaved = async (id: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/nutrition/saved/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { items?: SavedDietPlanItem[] };
      if (res.ok && data.items) {
        setSavedPlans(data.items);
        if (expandedPlanId === id) setExpandedPlanId(null);
      }
    } catch {
      // Ignore transient error
    }
  };

  const inputCls =
    'w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px] text-[#1f2c27] focus:border-[#285a4b] focus:outline-none';
  const labelCls = 'mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#495954]';

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#e3cdb9] bg-[#f7ece2] px-5 py-4">
        <div className="flex items-center gap-2 text-[#6e4223]">
          <UtensilsCrossed className="h-5 w-5" />
          <h2 className="font-['Plus_Jakarta_Sans'] text-[17px] font-bold">
            Personalized Indian Dietary Plan Generator
          </h2>
        </div>
        <p className="mt-1 text-[12px] text-[#754b2c]">
          Supports Mixed Indian, South Indian, and North Indian meals with representative
          IFCT-2017 / ICMR-NIN estimated nutritional values, allergen filtering, and safe calorie floors.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 space-y-4 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Cuisine Pattern</label>
              <select value={regionStyle} onChange={(e) => setRegionStyle(e.target.value as RegionCuisine)} className={inputCls}>
                <option value="south_indian">South Indian</option>
                <option value="north_indian">North Indian</option>
                <option value="indian_mixed">Mixed Indian</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Preference</label>
              <select value={preference} onChange={(e) => setPreference(e.target.value as DietPreference)} className={inputCls}>
                <option value="vegetarian">Vegetarian</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="non_vegetarian">Non-Vegetarian</option>
                <option value="vegan">Vegan</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Goal</label>
              <select value={goal} onChange={(e) => setGoal(e.target.value as NutritionGoal)} className={inputCls}>
                <option value="metabolic_balance">Metabolic Balance</option>
                <option value="healthy_weight_loss">Gradual Weight Loss</option>
                <option value="maintain">Maintain Weight</option>
                <option value="muscle_support">Muscle Support</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Activity Level</label>
              <select
                value={activityLevel}
                onChange={(e) => setActivityLevel(e.target.value as 'sedentary' | 'light' | 'moderate' | 'active')}
                className={inputCls}
              >
                <option value="sedentary">Sedentary</option>
                <option value="light">Lightly Active</option>
                <option value="moderate">Moderately Active</option>
                <option value="active">Very Active</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Sex (BMR formula)</label>
              <select value={sex} onChange={(e) => setSex(e.target.value as 'female' | 'male')} className={inputCls}>
                <option value="female">Female</option>
                <option value="male">Male</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Age (yrs)</label>
              <NumericInput value={age} onValueChange={setAge} placeholder="18-100" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Height (cm)</label>
              <NumericInput allowDecimal value={heightCm} onValueChange={setHeightCm} placeholder="120-230" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Weight (kg)</label>
              <NumericInput allowDecimal value={weightKg} onValueChange={setWeightKg} placeholder="30-220" className={inputCls} />
            </div>
          </div>

          <div>
            <label className={labelCls}>Allergies / Intolerances (optional)</label>
            <input
              type="text"
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="e.g., dairy, gluten, peanut, egg, fish"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Health Conditions (optional)</label>
            <input
              type="text"
              value={healthConditions}
              onChange={(e) => setHealthConditions(e.target.value)}
              placeholder="e.g., diabetes, hypertension, kidney disease"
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
            {loading ? 'Generating Plan...' : 'Generate Personalized Dietary Plan'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-5">
          {notice && (
            <div className="rounded-xl border border-[#b7d6c5] bg-[#e3f1e9] px-4 py-2.5 text-[13px] text-[#1f5140]">
              {notice}
            </div>
          )}

          {plan ? (
            <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1f2c27]">
                    {plan.title}
                  </h3>
                  <p className="text-[12px] text-[#53625d]">
                    Allergens avoided: {plan.allergiesAvoided} · Conditions considered:{' '}
                    {plan.conditionsConsidered}
                  </p>
                </div>
                {token && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSavePlan()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#b7d6c5] bg-[#e2efe7] px-3 py-1.5 text-[12px] font-semibold text-[#1e4f3f] hover:bg-[#d3e6db] disabled:opacity-60"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    {saving ? 'Saving...' : 'Save Plan'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  { label: 'Est. Calories', val: `${plan.estimatedCalories} kcal` },
                  { label: 'Protein', val: `${plan.proteinG} g` },
                  { label: 'Carbs', val: `${plan.carbsG} g` },
                  { label: 'Fat', val: `${plan.fatG} g` },
                  { label: 'Fiber Goal', val: `${plan.fiberG} g` },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl border border-[#e0dcd2] bg-[#fbfaf6] p-3 text-center">
                    <div className="text-[10px] font-semibold uppercase text-[#61706b]">{m.label}</div>
                    <div className="mt-0.5 text-[15px] font-bold text-[#1f2c27]">{m.val}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                {plan.meals.map((meal) => (
                  <div key={meal.mealTime} className="rounded-xl border border-[#dedad1] bg-[#fbfaf6] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wide text-[#7c4d2b]">
                          {meal.mealTime}
                        </span>
                        <h4 className="font-['Plus_Jakarta_Sans'] text-[15px] font-bold text-[#1f2c27]">
                          {meal.title}
                        </h4>
                      </div>
                      <span className="text-[12px] font-semibold text-[#285a4b]">
                        ~{meal.estimatedKcal} kcal · ~{meal.proteinG}g protein
                      </span>
                    </div>
                    <ul className="mt-2 space-y-1 text-[13px] text-[#35443f]">
                      {meal.items.map((i) => (
                        <li key={i}>• {i}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#e3d2a4] bg-[#f7efd7] p-3 text-[12px] text-[#664f16] space-y-1">
                {plan.notes.map((n) => (
                  <p key={n}>• {n}</p>
                ))}
              </div>
              <p className="text-[11px] text-[#5e6b66]">{plan.estimationDisclaimer}</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-8 text-center">
              <UtensilsCrossed className="mx-auto h-9 w-9 text-[#7c4d2b]" />
              <h3 className="mt-3 font-['Plus_Jakarta_Sans'] text-[17px] font-bold text-[#1f2c27]">
                Generate Your Personalized Indian Meal Plan
              </h3>
              <p className="mt-1 text-[13px] text-[#55635e]">
                Choose South Indian, North Indian, or Mixed Indian cuisine along with dietary
                preference, allergies, and health goals.
              </p>
            </div>
          )}

          {/* Persistent Saved Dietary Plans */}
          <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-3">
            <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
              Saved Dietary Plans ({savedPlans.length})
            </h3>
            {savedPlans.length === 0 ? (
              <p className="text-[13px] text-[#5e6c67]">
                No saved plans yet. Generate a plan and click “Save Plan” to revisit it anytime.
              </p>
            ) : (
              <div className="space-y-2.5">
                {savedPlans.map((sp) => {
                  const open = expandedPlanId === sp.id;
                  return (
                    <div key={sp.id} className="rounded-xl border border-[#dedad1] bg-[#fbfaf6] p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedPlanId(open ? null : sp.id)}
                          className="text-left flex-1"
                        >
                          <div className="text-[14px] font-bold text-[#1f2c27]">{sp.title}</div>
                          <div className="text-[11px] text-[#5c6a65]">
                            ~{sp.estimatedCalories} kcal · {sp.proteinG}g P · {sp.carbsG}g C · {sp.fatG}g F · Saved {new Date(sp.createdAt).toLocaleString()}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSaved(sp.id)}
                          aria-label="Delete saved dietary plan"
                          className="rounded-lg border border-[#e3bdb1] bg-[#f7e7e2] p-1.5 text-[#833d26] hover:bg-[#f0d6ce]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {open && (
                        <div className="mt-3 space-y-2 border-t border-[#e5e1d8] pt-3">
                          {sp.meals.map((m) => (
                            <div key={m.mealTime} className="text-[12px] text-[#2f3e39]">
                              <strong>{m.mealTime}:</strong> {m.title} (~{m.estimatedKcal} kcal) — {m.items.join(', ')}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
