import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  Download,
  HeartPulse,
  Info,
  ShieldCheck,
} from 'lucide-react';
import {
  CLINICAL_ASSESSMENT_DEFS,
  type ClinicalAssessmentId,
  type ClinicalAssessmentResult,
} from '../../lib/clinicalAssessments';
import type { MlAssessmentSupplement } from '../../data/mlTypes';
import { NumericInput } from '../../components/NumericInput';
import { parseNumericField } from '../../lib/numericInput';
import { useAuth } from '../../context/AuthContext';

interface SavedAssessmentItem {
  id: string;
  assessmentId: string;
  title: string;
  category: string;
  scoreLabel: string;
  riskBand: 'low' | 'moderate' | 'elevated';
  methodology: string;
  summary: string;
  createdAt: string;
}

const CATEGORIES = ['All', 'Heart & Vascular', 'Metabolic', 'Organ Systems', 'Lifestyle'];

function buildInitialValues(assessmentId: ClinicalAssessmentId): Record<string, boolean | string> {
  const def = CLINICAL_ASSESSMENT_DEFS.find((d) => d.id === assessmentId) ?? CLINICAL_ASSESSMENT_DEFS[0];
  const values: Record<string, boolean | string> = {};
  for (const field of def.fields) {
    values[field.key] = field.type === 'boolean' ? Boolean(field.defaultValue) : String(field.defaultValue);
  }
  return values;
}

export function RiskPredictionModule() {
  const { token } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [activeId, setActiveId] = useState<ClinicalAssessmentId>('cardiovascular_health');
  const [values, setValues] = useState<Record<string, boolean | string>>(() =>
    buildInitialValues('cardiovascular_health'),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ClinicalAssessmentResult | null>(null);
  const [mlSupplement, setMlSupplement] = useState<MlAssessmentSupplement | null>(null);
  const [activeCaps, setActiveCaps] = useState<
    Record<string, { modelName: string; algorithm: string; version: string; testRocAuc: number | null }>
  >({});
  const [history, setHistory] = useState<SavedAssessmentItem[]>([]);

  const visibleDefs = useMemo(
    () =>
      selectedCategory === 'All'
        ? CLINICAL_ASSESSMENT_DEFS
        : CLINICAL_ASSESSMENT_DEFS.filter((d) => d.category === selectedCategory),
    [selectedCategory],
  );

  const activeDef = useMemo(
    () => CLINICAL_ASSESSMENT_DEFS.find((d) => d.id === activeId) ?? CLINICAL_ASSESSMENT_DEFS[0],
    [activeId],
  );

  useEffect(() => {
    if (!token) return;
    fetch('/api/assessments', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: SavedAssessmentItem[] } | null) => {
        if (d?.items) setHistory(d.items);
      })
      .catch(() => {});
    fetch('/api/assessments/capabilities', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            activeByAssessment?: Record<
              string,
              { modelName: string; algorithm: string; version: string; testRocAuc: number | null }
            >;
          } | null,
        ) => {
          if (d?.activeByAssessment) setActiveCaps(d.activeByAssessment);
        },
      )
      .catch(() => {});
  }, [token]);

  const handleSelectAssessment = (id: ClinicalAssessmentId) => {
    setActiveId(id);
    setValues(buildInitialValues(id));
    setResult(null);
    setMlSupplement(null);
    setError(null);
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedInputs: Record<string, number | boolean | string> = {};
    for (const field of activeDef.fields) {
      if (field.type === 'boolean') {
        parsedInputs[field.key] = Boolean(values[field.key]);
      } else if (field.type === 'number') {
        const allowDecimal = typeof field.step === 'number' && !Number.isInteger(field.step);
        const parsed = parseNumericField(String(values[field.key] ?? ''), {
          label: field.label,
          min: field.min,
          max: field.max,
          integer: !allowDecimal,
          required: true,
        });
        if (!parsed.ok || parsed.value === undefined) {
          setError(parsed.ok ? `${field.label} is required.` : parsed.error);
          return;
        }
        parsedInputs[field.key] = parsed.value;
      } else {
        parsedInputs[field.key] = String(values[field.key] ?? '');
      }
    }

    setLoading(true);
    try {
      const res = await fetch('/api/assessments/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ assessmentId: activeId, inputs: parsedInputs }),
      });
      const data = (await res.json()) as {
        result?: ClinicalAssessmentResult;
        savedRecord?: SavedAssessmentItem | null;
        mlSupplement?: MlAssessmentSupplement;
        error?: string;
      };
      if (!res.ok || !data.result) {
        setError(data.error || 'Could not calculate this assessment. Please verify your inputs.');
        return;
      }
      setResult(data.result);
      setMlSupplement(data.mlSupplement ?? null);
      if (data.savedRecord) {
        setHistory((prev) => [data.savedRecord!, ...prev]);
      } else {
        setHistory((prev) => [
          {
            id: `local-${Date.now()}`,
            assessmentId: data.result!.assessmentId,
            title: data.result!.title,
            category: data.result!.category,
            scoreLabel: data.result!.scoreLabel,
            riskBand: data.result!.riskBand,
            methodology: data.result!.methodology,
            summary: data.result!.summary,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
    } catch {
      setError('Unable to reach the assessment calculation service.');
    } finally {
      setLoading(false);
    }
  };

  const exportCsv = () => {
    const rows = history.map((h) =>
      [new Date(h.createdAt).toISOString(), h.title, h.category, h.scoreLabel, h.riskBand, h.summary]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = ['Timestamp,Assessment,Category,Score,Risk Band,Summary', ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medivision-health-assessments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const badgeClass =
    result?.riskBand === 'low'
      ? 'bg-[#dcebe2] text-[#225444] border-[#b7d6c5]'
      : result?.riskBand === 'moderate'
        ? 'bg-[#e3edf6] text-[#2b567a] border-[#c4d7ea]'
        : 'bg-[#f6e4de] text-[#863f2a] border-[#e2bdb0]';

  const inputCls =
    'w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[14px] text-[#1f2c27] focus:border-[#285a4b] focus:outline-none';
  const labelCls = 'mb-1 block text-[12px] font-semibold text-[#3f4e49]';

  return (
    <div className="space-y-6">
      {/* Transparent Methodology Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#c6dace] bg-[#e6f0ea] px-5 py-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-[14px] font-bold text-[#1e4b3d]">
            <ShieldCheck className="h-4 w-4" />
            13 Evidence-Based Rule-Based Health Assessments
          </div>
          <p className="text-[12px] text-[#2b584a]">
            Uses transparent public-guideline formulas and factor rubrics (WHO, AHA/ACC, ICMR-NIN,
            NIDDK, CDC, NHS). Non-ML and non-diagnostic — always ready without an external ML server.
          </p>
        </div>
        <span className="rounded-lg border border-[#b2cec0] bg-[#f4faf6] px-2.5 py-1 font-['IBM_Plex_Mono'] text-[11px] font-semibold text-[#245646]">
          Rule-Based Engine Ready
        </span>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`rounded-xl px-3.5 py-1.5 text-[12px] font-semibold transition-colors ${
              selectedCategory === cat
                ? 'bg-[#285a4b] text-[#f8f6f1]'
                : 'border border-[#d5d1c8] bg-[#f7f4ed] text-[#35443f] hover:bg-[#eae6dd]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Assessment Selector Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {visibleDefs.map((def) => {
          const active = def.id === activeId;
          const hasMl = Boolean(activeCaps[def.id]);
          return (
            <button
              key={def.id}
              type="button"
              onClick={() => handleSelectAssessment(def.id)}
              className={`rounded-xl border p-3 text-left transition-colors ${
                active
                  ? 'border-[#285a4b] bg-[#285a4b] text-[#f8f6f1]'
                  : 'border-[#d6d2c8] bg-[#f8f5ef] text-[#25342f] hover:bg-[#ece8df]'
              }`}
            >
              <div className={`text-[10px] font-semibold uppercase tracking-wide ${active ? 'text-[#c9e3d6]' : 'text-[#61706b]'}`}>
                {def.category}{hasMl ? ' · ML Supplement' : ''}
              </div>
              <div className="mt-0.5 text-[13px] font-bold leading-snug">{def.shortTitle}</div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Card */}
        <form
          onSubmit={handleRun}
          className="lg:col-span-5 rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-6 space-y-4"
        >
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#285a4b]">
              {activeDef.category}
            </div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1f2c27]">
              {activeDef.title}
            </h2>
            <p className="mt-1 text-[13px] text-[#53625d]">{activeDef.description}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {activeDef.fields.map((field) => {
              if (field.type === 'boolean') {
                return (
                  <label
                    key={field.key}
                    className="col-span-2 flex items-center gap-2.5 rounded-xl border border-[#e0dcd3] bg-[#f2eee6] px-3 py-2 text-[13px] text-[#2c3b36]"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(values[field.key])}
                      onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.checked }))}
                      className="h-4 w-4 accent-[#285a4b]"
                    />
                    {field.label}
                  </label>
                );
              }
              const allowDecimal = typeof field.step === 'number' && !Number.isInteger(field.step);
              const allowNegative = typeof field.min === 'number' && field.min < 0;
              return (
                <div key={field.key}>
                  <label className={labelCls}>
                    {field.label}
                    {field.unit ? ` (${field.unit})` : ''}
                  </label>
                  <NumericInput
                    allowDecimal={allowDecimal}
                    allowNegative={allowNegative}
                    value={String(values[field.key] ?? '')}
                    placeholder={
                      typeof field.min === 'number' && typeof field.max === 'number'
                        ? `${field.min}-${field.max}`
                        : undefined
                    }
                    onValueChange={(nextVal) =>
                      setValues((prev) => ({
                        ...prev,
                        [field.key]: nextVal,
                      }))
                    }
                    className={inputCls}
                  />
                </div>
              );
            })}
          </div>

          <div className="rounded-xl border border-[#e0dcd2] bg-[#f2eee6] px-3 py-2 text-[11px] text-[#4c5b56]">
            <Info className="mr-1 inline h-3.5 w-3.5 text-[#285a4b]" />
            {activeDef.methodologyLabel}
          </div>

          {error && (
            <div className="rounded-xl border border-[#e3bdb1] bg-[#f6e5df] px-3.5 py-2.5 text-[13px] text-[#833d26]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#285a4b] py-2.5 text-[14px] font-semibold text-[#f8f6f1] transition-colors hover:bg-[#1e463a] disabled:opacity-60"
          >
            {loading ? 'Calculating...' : `Calculate ${activeDef.shortTitle} Assessment`}
          </button>
        </form>

        {/* Results Panel */}
        <div className="lg:col-span-7 space-y-5">
          {!result ? (
            <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-8 text-center">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e3efe8] text-[#285a4b]">
                {activeDef.category === 'Lifestyle' ? (
                  <Activity className="h-6 w-6" />
                ) : (
                  <HeartPulse className="h-6 w-6" />
                )}
              </div>
              <h3 className="mt-4 font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1f2c27]">
                Transparent Scoring & Guidance
              </h3>
              <p className="mt-1.5 max-w-md text-[13px] text-[#55635e]">
                Select any of the 13 assessments and calculate to view contributing factors,
                monitoring steps, escalation advice, and save your record securely.
              </p>
            </div>
          ) : (
            <>
              {result.emergencyAlert && (
                <div className="rounded-2xl border border-[#d98d7a] bg-[#fae5df] p-4 text-[#7c2515]">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                    <div className="text-[13px] leading-relaxed">
                      <div className="font-bold">Urgent Safety Alert</div>
                      <p className="mt-0.5">{result.emergencyAlert}</p>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-[12px] font-semibold uppercase tracking-wide text-[#53625d]">
                      {result.title} · Rule-Based Clinical Formula (Primary)
                    </div>
                    <div className="mt-1 font-['Plus_Jakarta_Sans'] text-[32px] font-bold leading-tight text-[#1f2c27]">
                      {result.scoreLabel}
                    </div>
                    <p className="mt-1.5 text-[14px] text-[#45534e]">{result.summary}</p>
                  </div>
                  <span className={`rounded-lg border px-3 py-1.5 text-[12px] font-bold uppercase ${badgeClass}`}>
                    {result.riskBand} band
                  </span>
                </div>
                <div className="mt-4 rounded-xl border border-[#dfd8ca] bg-[#f1ede4] px-3.5 py-2.5 text-[12px] text-[#4c5a55]">
                  <strong>Methodology:</strong> {result.methodology} — {result.disclaimer}
                </div>
              </div>

              {mlSupplement && (
                <div className="rounded-2xl border border-[#c9c1df] bg-[#f2eff9] p-5 text-[#2d2449]">
                  {mlSupplement.available ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[12px] font-bold uppercase tracking-wide text-[#52437d]">
                          {mlSupplement.badge} · {mlSupplement.version}
                        </div>
                        <div className="font-['IBM_Plex_Mono'] text-[12px] font-semibold tabular-nums text-[#413564]">
                          Test ROC-AUC: {mlSupplement.testRocAuc !== null && mlSupplement.testRocAuc !== undefined ? mlSupplement.testRocAuc.toFixed(3) : 'N/A'} · Acc:{' '}
                          {mlSupplement.testAccuracy !== undefined ? `${(mlSupplement.testAccuracy * 100).toFixed(1)}%` : 'N/A'}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-baseline justify-between gap-3">
                        <div>
                          <div className="font-semibold text-[15px]">{mlSupplement.modelName}</div>
                          <div className="text-[12px] text-[#4d4172]">
                            Cohort: {mlSupplement.datasetName} · Features mapped:{' '}
                            {(mlSupplement.featuresMapped ?? []).map((f) => `${f.feature}=${f.value}`).join(', ')}
                          </div>
                        </div>
                        <div className="font-['IBM_Plex_Mono'] text-[22px] font-bold tabular-nums text-[#3a2d61]">
                          {mlSupplement.estimatedProbabilityPercent}% ({mlSupplement.riskBand})
                        </div>
                      </div>
                      <p className="text-[11.5px] leading-relaxed text-[#4b406c]">{mlSupplement.disclaimer}</p>
                    </div>
                  ) : (
                    <div className="text-[12px] text-[#4d4172]">
                      <strong>{mlSupplement.badge}:</strong> {mlSupplement.disclaimer}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-6">
                <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                  Contributing Factor Points
                </h3>
                <div className="mt-3 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={result.contributingFactors} layout="vertical" margin={{ left: 10, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#dbd7ce" />
                      <XAxis type="number" stroke="#53605b" fontSize={11} />
                      <YAxis type="category" dataKey="factor" width={145} stroke="#42514c" fontSize={11} />
                      <Tooltip />
                      <ReferenceLine x={0} stroke="#6f7c77" />
                      <Bar dataKey="points" name="Rule Points" radius={[0, 4, 4, 0]}>
                        {result.contributingFactors.map((entry) => (
                          <Cell
                            key={entry.factor}
                            fill={
                              entry.impact === 'increases'
                                ? '#b56847'
                                : entry.impact === 'decreases'
                                  ? '#285a4b'
                                  : '#78898a'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-[#c6dace] bg-[#e5f0e9] p-5">
                  <h3 className="font-['Plus_Jakarta_Sans'] text-[15px] font-bold text-[#1f4d3f]">
                    Recommendations
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-[13px] text-[#284f42]">
                    {result.recommendations.map((g) => (
                      <li key={g}>• {g}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-[#c4d7ea] bg-[#e6eff8] p-5">
                  <h3 className="font-['Plus_Jakarta_Sans'] text-[15px] font-bold text-[#214b70]">
                    Monitoring & Escalation
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-[13px] text-[#2a547a]">
                    {result.monitoringGuidance.map((m) => (
                      <li key={m}>• {m}</li>
                    ))}
                  </ul>
                  <p className="mt-3 rounded-lg bg-[#d8e6f4] px-3 py-2 text-[12px] font-medium text-[#1e4366]">
                    {result.escalationAdvice}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Persistent Assessment History */}
      {history.length > 0 && (
        <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="font-['Plus_Jakarta_Sans'] text-[15px] font-bold text-[#1f2c27]">
              Saved Assessment History ({history.length})
            </h3>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#cfc9be] bg-[#eeeae1] px-3 py-1.5 text-[12px] font-semibold text-[#2a3833]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-[12px]">
              <thead className="border-b border-[#dedad1] text-[#55635e]">
                <tr>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Assessment</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2">Band</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6e2d9]">
                {history.slice(0, 15).map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 pr-3 font-['IBM_Plex_Mono']">{new Date(h.createdAt).toLocaleString()}</td>
                    <td className="py-2 pr-3 font-medium">{h.title}</td>
                    <td className="py-2 pr-3">{h.category}</td>
                    <td className="py-2 pr-3 font-semibold">{h.scoreLabel}</td>
                    <td className="py-2 uppercase">{h.riskBand}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
