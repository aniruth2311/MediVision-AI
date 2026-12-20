import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Cpu,
  Database,
  Download,
  ExternalLink,
  FlaskConical,
  Play,
  Power,
  Search,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import type {
  DatasetAccessRequirement,
  DatasetCatalogEntry,
  DatasetCategory,
  MlAlgorithm,
  MlOverviewSummary,
  SplitEvaluationMetrics,
  TrainedModelRecord,
  TrainingJobRecord,
} from '../data/mlTypes';
import { NumericInput } from './NumericInput';
import { parseNumericField } from '../lib/numericInput';

interface AdminMlManagerProps {
  token: string;
  onNotice: (kind: 'ok' | 'err', text: string) => void;
}

type MlSubTab = 'catalogue' | 'training' | 'models';

const ALGO_OPTIONS: { value: MlAlgorithm; label: string; group: 'tabular' | 'imaging' }[] = [
  { value: 'logistic_regression', label: 'Logistic Regression (L2 + Class Weights)', group: 'tabular' },
  { value: 'random_forest', label: 'Random Forest (Gini Ensemble)', group: 'tabular' },
  { value: 'gradient_boosting', label: 'Gradient Boosted Trees (Log-Loss)', group: 'tabular' },
  { value: 'cnn_densenet121', label: 'DenseNet-121 Imaging CNN (Requires GPU/Archive)', group: 'imaging' },
  { value: 'cnn_efficientnet_b0', label: 'EfficientNet-B0 Dermoscopy CNN (Requires GPU/Archive)', group: 'imaging' },
];

function pct(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  return `${(val * 100).toFixed(1)}%`;
}

function numFmt(val: number | null | undefined, digits = 3): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  return val.toFixed(digits);
}

export function AdminMlManager({ token, onNotice }: AdminMlManagerProps) {
  const [subTab, setSubTab] = useState<MlSubTab>('catalogue');
  const [datasets, setDatasets] = useState<DatasetCatalogEntry[]>([]);
  const [jobs, setJobs] = useState<TrainingJobRecord[]>([]);
  const [models, setModels] = useState<TrainedModelRecord[]>([]);
  const [overview, setOverview] = useState<MlOverviewSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Catalogue filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<DatasetCategory | 'ALL'>('ALL');
  const [accessFilter, setAccessFilter] = useState<DatasetAccessRequirement | 'ALL'>('ALL');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [selectedDataset, setSelectedDataset] = useState<DatasetCatalogEntry | null>(null);
  const [importCsvText, setImportCsvText] = useState('');

  // Training form
  const [trainDatasetId, setTrainDatasetId] = useState('uci-heart-cleveland');
  const [trainAlgo, setTrainAlgo] = useState<MlAlgorithm>('logistic_regression');
  const [classWeighting, setClassWeighting] = useState<'balanced' | 'none'>('balanced');
  const [valFraction, setValFraction] = useState('0.15');
  const [testFraction, setTestFraction] = useState('0.15');
  const [epochs, setEpochs] = useState('260');
  const [nEstimators, setNEstimators] = useState('32');
  const [learningRate, setLearningRate] = useState('0.1');
  const [seed, setSeed] = useState('42');
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);

  // Model evaluation inspector
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/datasets', {
        headers: { Authorization: `Bearer ${token}` },
        signal,
      });
      if (!res.ok) {
        onNotice('err', 'Could not load dataset & ML governance registry.');
        return;
      }
      const data = (await res.json()) as {
        datasets: DatasetCatalogEntry[];
        models: TrainedModelRecord[];
        jobs: TrainingJobRecord[];
        overview: MlOverviewSummary;
      };
      setDatasets(data.datasets ?? []);
      setModels(data.models ?? []);
      setJobs(data.jobs ?? []);
      setOverview(data.overview ?? null);
      setSelectedModelId((prev) => prev ?? (data.models?.[0]?.id ?? null));
      setSelectedDataset((prev) =>
        prev ? (data.datasets ?? []).find((d) => d.id === prev.id) ?? prev : null,
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      onNotice('err', 'Network error loading ML registry.');
    } finally {
      setLoading(false);
    }
  }, [token, onNotice]);

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const filteredDatasets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return datasets.filter((d) => {
      if (categoryFilter !== 'ALL' && d.category !== categoryFilter) return false;
      if (accessFilter !== 'ALL' && d.accessRequirement !== accessFilter) return false;
      if (stageFilter !== 'ALL') {
        if (stageFilter === 'downloaded' && !d.downloaded) return false;
        else if (stageFilter === 'validated' && !d.validated) return false;
        else if (stageFilter === 'training_ready' && !d.trainingReady) return false;
        else if (stageFilter === 'suitable' && !d.suitableForTraining) return false;
        else if (
          !['downloaded', 'validated', 'training_ready', 'suitable'].includes(stageFilter) &&
          d.verificationStage !== stageFilter
        ) {
          return false;
        }
      }
      if (q) {
        const hay = `${d.name} ${d.key} ${d.category} ${d.medicalApplication} ${d.modality} ${d.sourceOrganization} ${d.license} ${d.targetLabels}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [datasets, search, categoryFilter, accessFilter, stageFilter]);

  const selectedModel = useMemo(
    () => models.find((m) => m.id === selectedModelId) ?? models[0] ?? null,
    [models, selectedModelId],
  );

  const handleDownloadDataset = async (dataset: DatasetCatalogEntry) => {
    setBusyKey(`dl-${dataset.id}`);
    try {
      const res = await fetch(`/api/admin/datasets/${dataset.id}/download`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { dataset?: DatasetCatalogEntry; error?: string };
      if (!res.ok || !data.dataset) {
        onNotice('err', data.error || `Download unavailable for ${dataset.name}.`);
        return;
      }
      onNotice(
        'ok',
        `Downloaded & validated ${data.dataset.name} (${data.dataset.localEvidence?.parsedRows ?? 0} rows).`,
      );
      setSelectedDataset(data.dataset);
      await loadData();
    } catch {
      onNotice('err', `Download request failed for ${dataset.name}.`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleImportCsv = async (dataset: DatasetCatalogEntry) => {
    if (!importCsvText.trim()) {
      onNotice('err', 'Paste CSV content or choose a local CSV file first.');
      return;
    }
    setBusyKey(`imp-${dataset.id}`);
    try {
      const res = await fetch(`/api/admin/datasets/${dataset.id}/import`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ csvText: importCsvText }),
      });
      const data = (await res.json()) as { dataset?: DatasetCatalogEntry; error?: string };
      if (!res.ok || !data.dataset) {
        onNotice('err', data.error || 'CSV import validation failed.');
        return;
      }
      onNotice(
        'ok',
        `Imported & validated ${data.dataset.name} (${data.dataset.localEvidence?.parsedRows ?? 0} rows).`,
      );
      setImportCsvText('');
      setSelectedDataset(data.dataset);
      await loadData();
    } catch {
      onNotice('err', 'Failed to upload CSV payload.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunTraining = async (e: React.FormEvent) => {
    e.preventDefault();

    const parsedVal = parseNumericField(valFraction, {
      label: 'Validation Split',
      min: 0.1,
      max: 0.25,
      required: true,
    });
    if (!parsedVal.ok || parsedVal.value === undefined) {
      onNotice('err', parsedVal.ok ? 'Validation Split is required.' : parsedVal.error);
      return;
    }
    const parsedTest = parseNumericField(testFraction, {
      label: 'Test Holdout Split',
      min: 0.1,
      max: 0.3,
      required: true,
    });
    if (!parsedTest.ok || parsedTest.value === undefined) {
      onNotice('err', parsedTest.ok ? 'Test Holdout Split is required.' : parsedTest.error);
      return;
    }
    const parsedEpochs = parseNumericField(epochs, {
      label: 'Epochs',
      min: 40,
      max: 500,
      integer: true,
      required: trainAlgo === 'logistic_regression',
    });
    if (!parsedEpochs.ok) {
      onNotice('err', parsedEpochs.error);
      return;
    }
    const parsedEstimators = parseNumericField(nEstimators, {
      label: 'Estimators / Trees',
      min: 10,
      max: 80,
      integer: true,
      required: trainAlgo !== 'logistic_regression',
    });
    if (!parsedEstimators.ok) {
      onNotice('err', parsedEstimators.error);
      return;
    }
    const parsedLr = parseNumericField(learningRate, {
      label: 'Learning Rate',
      min: 0.01,
      max: 0.5,
      required: true,
    });
    if (!parsedLr.ok || parsedLr.value === undefined) {
      onNotice('err', parsedLr.ok ? 'Learning Rate is required.' : parsedLr.error);
      return;
    }
    const parsedSeed = parseNumericField(seed, {
      label: 'Random Seed',
      integer: true,
      required: true,
    });
    if (!parsedSeed.ok || parsedSeed.value === undefined) {
      onNotice('err', parsedSeed.ok ? 'Random Seed is required.' : parsedSeed.error);
      return;
    }

    setBusyKey('train-run');
    try {
      const res = await fetch('/api/admin/ml/train', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          datasetId: trainDatasetId,
          algorithm: trainAlgo,
          hyperparameters: {
            valFraction: parsedVal.value,
            testFraction: parsedTest.value,
            epochs: parsedEpochs.value ?? 260,
            nEstimators: parsedEstimators.value ?? 32,
            learningRate: parsedLr.value,
            classWeighting,
            seed: parsedSeed.value,
          },
        }),
      });
      const data = (await res.json()) as {
        job?: TrainingJobRecord;
        model?: TrainedModelRecord | null;
        error?: string;
      };
      if (!res.ok || !data.job) {
        onNotice('err', data.error || 'Training job could not start.');
        return;
      }
      if (data.job.status === 'completed' && data.model) {
        onNotice(
          'ok',
          `Trained ${data.model.name} (${data.model.version}) — Test Accuracy ${pct(data.model.metrics.test.accuracy)}, ROC-AUC ${numFmt(data.model.metrics.test.rocAuc)}.`,
        );
        setSelectedModelId(data.model.id);
      } else if (data.job.status === 'blocked') {
        onNotice('err', `Training blocked: ${data.job.blockedReason}`);
      }
      setExpandedJobId(data.job.id);
      await loadData();
    } catch {
      onNotice('err', 'Training request failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleModelActive = async (model: TrainedModelRecord) => {
    const action = model.active ? 'deactivate' : 'activate';
    setBusyKey(`mdl-${model.id}`);
    try {
      const res = await fetch(`/api/admin/ml/models/${model.id}/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { model?: TrainedModelRecord; error?: string };
      if (!res.ok || !data.model) {
        onNotice('err', data.error || `Could not ${action} model.`);
        return;
      }
      onNotice(
        'ok',
        `${data.model.name} is now ${data.model.active ? 'activated as an experimental supplement' : 'deactivated'}.`,
      );
      await loadData();
    } catch {
      onNotice('err', 'Failed to update model activation state.');
    } finally {
      setBusyKey(null);
    }
  };

  const pipelineChartData = useMemo(() => {
    if (!overview) return [];
    return [
      { stage: 'Identified', count: overview.totalIdentified },
      { stage: 'Verified', count: overview.verifiedCount },
      { stage: 'Accessible', count: overview.accessibleCount },
      { stage: 'Downloaded', count: overview.downloadedCount },
      { stage: 'Validated', count: overview.validatedCount },
      { stage: 'Train Ready', count: overview.trainingReadyCount },
      { stage: 'Trained Mdls', count: overview.trainedModelsCount },
      { stage: 'Active Mdls', count: overview.activeModelsCount },
    ];
  }, [overview]);

  const stageLabel = (d: DatasetCatalogEntry) => {
    if (d.trainingReady) return 'Training Ready';
    if (d.validated) return 'Validated';
    if (d.downloaded) return 'Downloaded';
    if (d.verificationStage === 'accessible') return 'Open Direct URL';
    if (d.verificationStage === 'verified') return 'Source Verified';
    return 'Identified';
  };

  const stageClass = (d: DatasetCatalogEntry) => {
    if (d.trainingReady) return 'text-[#225444] font-semibold';
    if (d.verificationStage === 'accessible') return 'text-[#275175] font-semibold';
    if (d.verificationStage === 'verified') return 'text-[#52437d] font-medium';
    return 'text-[#7b5d1f] font-medium';
  };

  const renderSplitMetricsRow = (m: SplitEvaluationMetrics) => (
    <tr key={m.splitName}>
      <td className="px-3 py-2.5 font-semibold uppercase text-[#25342f]">{m.splitName}</td>
      <td className="px-3 py-2.5 font-['IBM_Plex_Mono'] tabular-nums">{m.sampleCount}</td>
      <td className="px-3 py-2.5 font-['IBM_Plex_Mono'] tabular-nums font-semibold">{pct(m.accuracy)}</td>
      <td className="px-3 py-2.5 font-['IBM_Plex_Mono'] tabular-nums">{pct(m.precision)}</td>
      <td className="px-3 py-2.5 font-['IBM_Plex_Mono'] tabular-nums">{pct(m.sensitivity)}</td>
      <td className="px-3 py-2.5 font-['IBM_Plex_Mono'] tabular-nums">{pct(m.specificity)}</td>
      <td className="px-3 py-2.5 font-['IBM_Plex_Mono'] tabular-nums">{pct(m.f1Score)}</td>
      <td className="px-3 py-2.5 font-['IBM_Plex_Mono'] tabular-nums font-semibold text-[#285a4b]">
        {numFmt(m.rocAuc)}
      </td>
      <td className="px-3 py-2.5 font-['IBM_Plex_Mono'] tabular-nums">{numFmt(m.brierScore)}</td>
    </tr>
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#c6dace] bg-[#e5f0e9] px-4 py-3 text-[13px] text-[#225142]">
        <ShieldAlert className="mr-2 inline h-4 w-4" />
        Administrator-only dataset governance, training pipelines, and model validation registry. Public users and non-admin roles cannot inspect datasets, raw files, training jobs, or unvalidated checkpoints.
      </div>

      {/* Self-Contained Local Compute & Runtime Card */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#c6dace] bg-[#f4f8f5] p-5">
        <div className="space-y-1 max-w-3xl">
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-[#285a4b]">
            <Cpu className="h-4 w-4" />
            Self-Contained Local ML Runtime
          </div>
          <div className="text-[16px] font-bold text-[#1d3b31]">
            In-Process Tabular Engine Active · External Inference Dependency Removed
          </div>
          <p className="text-[13px] leading-relaxed text-[#3a554b]">
            {overview?.runtimeCapabilities.imagingTrainingNote ??
              'Tabular risk training executes natively on CPU inside MediVision AI; imaging CNN training stays blocked without GPU acceleration and downloaded image archives.'}
          </p>
          {overview && (
            <div className="pt-1 text-[12px] text-[#4b635a] font-['IBM_Plex_Mono'] tabular-nums">
              {overview.runtimeCapabilities.cpuCores} vCPU · {overview.runtimeCapabilities.totalMemoryMb} MB RAM · GPU:{' '}
              {overview.runtimeCapabilities.gpuAvailable ? 'Available' : 'None (CPU-Only)'} · PyTorch:{' '}
              {overview.runtimeCapabilities.pytorchAvailable ? 'Installed' : 'Not Installed'}
            </div>
          )}
        </div>
        <div className="text-right font-['IBM_Plex_Mono'] text-[11px] font-semibold text-[#285a4b]">
          <div>LOCAL ENGINE ONLY</div>
          <div className="mt-1 text-[#52605b]">ZERO EXTERNAL ML ENDPOINT</div>
        </div>
      </div>

      {/* Live Overview KPI Strip */}
      {overview && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {[
            { label: 'Identified', val: overview.totalIdentified },
            { label: 'Source Verified', val: overview.verifiedCount },
            { label: 'Open Accessible', val: overview.accessibleCount },
            { label: 'Downloaded', val: overview.downloadedCount },
            { label: 'Validated', val: overview.validatedCount },
            { label: 'Training Ready', val: overview.trainingReadyCount },
            { label: 'Trained Models', val: overview.trainedModelsCount },
            { label: 'Active Models', val: overview.activeModelsCount },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-xl border border-[#d7d3c9] bg-[#f8f5ef] px-3.5 py-3"
            >
              <div className="text-[11px] font-medium text-[#5c6a65]">{kpi.label}</div>
              <div className="mt-1 font-['IBM_Plex_Mono'] text-[22px] font-bold tabular-nums text-[#1f2c27]">
                {kpi.val}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lifecycle Funnel Chart */}
      {pipelineChartData.length > 0 && (
        <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c28]">
              Dataset & Model Lifecycle Counts
            </h3>
            {overview && (
              <div className="text-[12px] text-[#55635e]">
                Imaging: <strong className="tabular-nums">{overview.medicalImagingCount}</strong> · Risk Prediction:{' '}
                <strong className="tabular-nums">{overview.riskPredictionCount}</strong> · Research:{' '}
                <strong className="tabular-nums">{overview.researchDatasetCount}</strong>
              </div>
            )}
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pipelineChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#dbd7ce" />
                <XAxis dataKey="stage" stroke="#53605b" fontSize={11} />
                <YAxis stroke="#53605b" fontSize={11} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" name="Live Count" fill="#285a4b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#dad6cd] pb-3">
        <button
          type="button"
          onClick={() => setSubTab('catalogue')}
          className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-xl px-4 py-2 text-[13px] font-semibold transition-colors ${
            subTab === 'catalogue'
              ? 'bg-[#285a4b] text-[#f8f6f1]'
              : 'border border-[#d5d1c8] bg-[#f8f5ef] text-[#35443f] hover:bg-[#eae6dd]'
          }`}
        >
          <Database className="h-4 w-4" />
          Dataset Catalogue ({datasets.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('training')}
          className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-xl px-4 py-2 text-[13px] font-semibold transition-colors ${
            subTab === 'training'
              ? 'bg-[#285a4b] text-[#f8f6f1]'
              : 'border border-[#d5d1c8] bg-[#f8f5ef] text-[#35443f] hover:bg-[#eae6dd]'
          }`}
        >
          <FlaskConical className="h-4 w-4" />
          Training Pipelines & Jobs ({jobs.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('models')}
          className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-xl px-4 py-2 text-[13px] font-semibold transition-colors ${
            subTab === 'models'
              ? 'bg-[#285a4b] text-[#f8f6f1]'
              : 'border border-[#d5d1c8] bg-[#f8f5ef] text-[#35443f] hover:bg-[#eae6dd]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          Models & Evaluation ({models.length})
        </button>
      </div>

      {/* ================================================================= */}
      {/* SUB-TAB 1: VERIFIED DATASET CATALOGUE                              */}
      {/* ================================================================= */}
      {subTab === 'catalogue' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef] p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#63726d]" />
              <input
                type="text"
                aria-label="Search datasets"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, disease, modality, license..."
                className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] py-2 pl-9 pr-3 text-[13px] text-[#1f2c27] focus:border-[#285a4b] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as DatasetCategory | 'ALL')}
              className="rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px] text-[#1f2c27]"
            >
              <option value="ALL">All Categories ({datasets.length})</option>
              <option value="Medical Imaging">Medical Imaging</option>
              <option value="Healthcare Risk Prediction">Healthcare Risk Prediction</option>
              <option value="Healthcare Research">Healthcare Research</option>
            </select>

            <select
              aria-label="Filter by access requirement"
              value={accessFilter}
              onChange={(e) => setAccessFilter(e.target.value as DatasetAccessRequirement | 'ALL')}
              className="rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px] text-[#1f2c27]"
            >
              <option value="ALL">All Access Tiers</option>
              <option value="open_direct">Open Direct Access</option>
              <option value="registration_required">Portal Registration Req.</option>
              <option value="credentialed_dua">Credentialed DUA Only</option>
            </select>

            <select
              aria-label="Filter by lifecycle stage"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px] text-[#1f2c27]"
            >
              <option value="ALL">All Verification Stages</option>
              <option value="training_ready">Training-Ready (Validated)</option>
              <option value="downloaded">Downloaded Locally</option>
              <option value="accessible">Open Direct URL Available</option>
              <option value="suitable">Suitable for Local CPU Training</option>
              <option value="verified">Source Verified</option>
              <option value="identified">Identified (Credentialed DUA)</option>
            </select>
          </div>

          <div className="text-[12px] text-[#5c6a65]">
            Showing <strong className="tabular-nums">{filteredDatasets.length}</strong> of{' '}
            <strong className="tabular-nums">{datasets.length}</strong> curated healthcare datasets
            {loading ? ' · Refreshing...' : ''}
          </div>

          {/* Selected Dataset Metadata Drawer */}
          {selectedDataset && (
            <div className="rounded-2xl border border-[#285a4b] bg-[#f4f8f5] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[12px] text-[#456358]">
                    {selectedDataset.category} · {selectedDataset.modality} · {selectedDataset.license}
                  </div>
                  <h4 className="mt-0.5 font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#19332a]">
                    {selectedDataset.name}
                  </h4>
                  <p className="mt-1 text-[13px] text-[#324d43]">{selectedDataset.medicalApplication}</p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={selectedDataset.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#b9cfc3] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#234e40] hover:bg-[#eaf2ed]"
                  >
                    Official Source
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    aria-label="Close dataset inspector"
                    onClick={() => setSelectedDataset(null)}
                    className="rounded-lg border border-[#cfc9be] bg-white p-1.5 text-[#35443f]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 text-[12px] text-[#2c443b] md:grid-cols-2">
                <div className="space-y-1.5">
                  <div><strong>Organization:</strong> {selectedDataset.sourceOrganization}</div>
                  <div><strong>Verified Scale:</strong> {selectedDataset.sampleCountLabel}</div>
                  <div><strong>Target Labels:</strong> {selectedDataset.targetLabels}</div>
                  <div><strong>Permitted Usage:</strong> {selectedDataset.permittedUsage}</div>
                </div>
                <div className="space-y-1.5">
                  <div><strong>Quality Considerations:</strong> {selectedDataset.qualityConsiderations}</div>
                  <div><strong>Limitations & Biases:</strong> {selectedDataset.knownLimitationsAndBiases}</div>
                  <div><strong>Split Protocol:</strong> {selectedDataset.splitStrategy}</div>
                  <div><strong>Training Suitability:</strong> {selectedDataset.suitabilityReason}</div>
                </div>
              </div>

              {selectedDataset.localEvidence ? (
                <div className="rounded-xl border border-[#b8d4c4] bg-white p-4 text-[12px] text-[#234639] space-y-2">
                  <div className="font-bold text-[#1e4b3d]">Verified Local Dataset Evidence (SHA-256 & Schema Checked)</div>
                  <div className="grid grid-cols-2 gap-2 font-['IBM_Plex_Mono'] sm:grid-cols-4">
                    <div>Rows: <strong className="tabular-nums">{selectedDataset.localEvidence.parsedRows}</strong></div>
                    <div>Features: <strong className="tabular-nums">{selectedDataset.localEvidence.featureCount}</strong></div>
                    <div>Missing Cells: <strong className="tabular-nums">{selectedDataset.localEvidence.missingValueCount}</strong></div>
                    <div>Size: <strong className="tabular-nums">{(selectedDataset.localEvidence.fileSizeBytes / 1024).toFixed(1)} KB</strong></div>
                  </div>
                  <div className="font-['IBM_Plex_Mono'] text-[11px] text-[#455e55] break-all">
                    File: {selectedDataset.localEvidence.localFilePath} · SHA256: {selectedDataset.localEvidence.sha256}
                  </div>
                  <div>
                    <strong>Class Distribution:</strong>{' '}
                    {Object.entries(selectedDataset.localEvidence.classDistribution)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ')}
                  </div>
                  {selectedDataset.localEvidence.validationWarnings.length > 0 && (
                    <ul className="list-disc pl-5 text-[#665021]">
                      {selectedDataset.localEvidence.validationWarnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-[#dfd8ca] bg-white p-3.5 text-[12px] text-[#55635e]">
                  Not downloaded locally yet. Lifecycle stage: <strong>{stageLabel(selectedDataset)}</strong>.
                </div>
              )}

              {/* Actions for selected dataset */}
              <div className="flex flex-wrap items-center gap-3">
                {selectedDataset.directDownloadUrl && (
                  <button
                    type="button"
                    disabled={busyKey === `dl-${selectedDataset.id}`}
                    onClick={() => void handleDownloadDataset(selectedDataset)}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#285a4b] px-4 py-2 text-[12px] font-semibold text-[#f8f6f1] hover:bg-[#1e463a] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {busyKey === `dl-${selectedDataset.id}`
                      ? 'Downloading & Validating...'
                      : selectedDataset.downloaded
                        ? 'Re-Download & Re-Validate'
                        : 'Download & Validate CSV'}
                  </button>
                )}

                {selectedDataset.tabularSchema && (
                  <button
                    type="button"
                    onClick={() => {
                      setTrainDatasetId(selectedDataset.id);
                      setTrainAlgo('logistic_regression');
                      setSubTab('training');
                    }}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#285a4b] bg-white px-4 py-2 text-[12px] font-semibold text-[#285a4b] hover:bg-[#eaf2ed]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Configure Training Pipeline
                  </button>
                )}
              </div>

              {selectedDataset.tabularSchema && (
                <div className="space-y-2 border-t border-[#d6e4dc] pt-3">
                  <label className="block text-[12px] font-semibold text-[#2c443b]">
                    Optional Admin CSV Import (validate & store local CSV copy for {selectedDataset.name})
                  </label>
                  <textarea
                    rows={3}
                    value={importCsvText}
                    onChange={(e) => setImportCsvText(e.target.value)}
                    placeholder={`Paste CSV text matching schema (${selectedDataset.tabularSchema.columns.slice(0, 6).join(', ')}...)`}
                    className="w-full rounded-xl border border-[#cbc7bd] bg-white p-2.5 font-['IBM_Plex_Mono'] text-[11px] text-[#1f2c27]"
                  />
                  <button
                    type="button"
                    disabled={busyKey === `imp-${selectedDataset.id}`}
                    onClick={() => void handleImportCsv(selectedDataset)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#b9cfc3] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#234e40] hover:bg-[#eaf2ed]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Validate & Import CSV
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Dataset Table */}
          <div className="overflow-x-auto rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef]">
            <table className="w-full min-w-[820px] text-left text-[12.5px]">
              <thead className="border-b border-[#dad6cd] bg-[#ebe7de] text-[11px] uppercase tracking-wider text-[#4d5b56]">
                <tr>
                  <th className="px-4 py-3">Dataset & Source</th>
                  <th className="px-4 py-3">Category · Modality</th>
                  <th className="px-4 py-3">Samples</th>
                  <th className="px-4 py-3">License · Access</th>
                  <th className="px-4 py-3">Lifecycle Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3dfd6]">
                {filteredDatasets.map((d) => (
                  <tr key={d.id} className="hover:bg-[#f2eee6]">
                    <td className="px-4 py-3 max-w-[260px]">
                      <div className="font-semibold text-[#1f2c27]">{d.name}</div>
                      <div className="text-[11px] text-[#5c6a65]">{d.sourceOrganization}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#2c3c36]">{d.category}</div>
                      <div className="text-[11px] text-[#5c6a65]">{d.modality}</div>
                    </td>
                    <td className="px-4 py-3 font-['IBM_Plex_Mono'] text-[11.5px] tabular-nums">
                      {d.localEvidence
                        ? `${d.localEvidence.parsedRows} verified rows`
                        : d.verifiedSampleCount
                          ? d.verifiedSampleCount.toLocaleString()
                          : d.sampleCountLabel}
                    </td>
                    <td className="px-4 py-3 max-w-[200px]">
                      <div className="text-[#2c3c36]">{d.license}</div>
                      <div className="text-[11px] text-[#5c6a65]">
                        {d.accessRequirement === 'open_direct'
                          ? 'Open Direct'
                          : d.accessRequirement === 'registration_required'
                            ? 'Registration Req.'
                            : 'Credentialed DUA'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className={stageClass(d)}>{stageLabel(d)}</div>
                      {d.downloaded && d.localEvidence && (
                        <div className="font-['IBM_Plex_Mono'] text-[10.5px] text-[#55635e]">
                          sha256:{d.localEvidence.sha256.slice(0, 10)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDataset(d)}
                          className="whitespace-nowrap rounded-lg border border-[#cfc9be] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#2a3833] hover:bg-[#ede9e0]"
                        >
                          Details
                        </button>
                        {d.directDownloadUrl && !d.downloaded && (
                          <button
                            type="button"
                            disabled={busyKey === `dl-${d.id}`}
                            onClick={() => void handleDownloadDataset(d)}
                            className="whitespace-nowrap rounded-lg bg-[#285a4b] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-[#1e463a] disabled:opacity-50"
                          >
                            {busyKey === `dl-${d.id}` ? 'Fetching...' : 'Download'}
                          </button>
                        )}
                        {d.trainingReady && (
                          <button
                            type="button"
                            onClick={() => {
                              setTrainDatasetId(d.id);
                              setTrainAlgo('logistic_regression');
                              setSubTab('training');
                            }}
                            className="whitespace-nowrap rounded-lg bg-[#52437d] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-[#413564]"
                          >
                            Train
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredDatasets.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#5c6a65]">
                      No datasets match the active search or filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: TRAINING PIPELINES & JOBS                              */}
      {/* ================================================================= */}
      {subTab === 'training' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleRunTraining}
            className="lg:col-span-5 rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef] p-5 space-y-4"
          >
            <div>
              <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
                Launch Model Training Job
              </h3>
              <p className="mt-1 text-[12px] text-[#55635e]">
                Select a downloaded, schema-validated tabular dataset or run an imaging pipeline check. Splits preserve stratification and subject/patient-ID boundaries where applicable.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#3f4e49]">Dataset</label>
              <select
                aria-label="Training dataset"
                value={trainDatasetId}
                onChange={(e) => setTrainDatasetId(e.target.value)}
                className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px] text-[#1f2c27]"
              >
                {datasets
                  .filter((d) => d.trainingReady || d.category === 'Medical Imaging' || d.directDownloadUrl)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.trainingReady ? '[Ready] ' : d.category === 'Medical Imaging' ? '[Imaging] ' : '[Download Req.] '}
                      {d.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#3f4e49]">Algorithm / Pipeline</label>
              <select
                aria-label="Training algorithm"
                value={trainAlgo}
                onChange={(e) => setTrainAlgo(e.target.value as MlAlgorithm)}
                className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px] text-[#1f2c27]"
              >
                {ALGO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#3f4e49]">Validation Split</label>
                <NumericInput
                  allowDecimal
                  value={valFraction}
                  onValueChange={setValFraction}
                  placeholder="0.1-0.25"
                  className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#3f4e49]">Test Holdout Split</label>
                <NumericInput
                  allowDecimal
                  value={testFraction}
                  onValueChange={setTestFraction}
                  placeholder="0.1-0.3"
                  className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#3f4e49]">
                  {trainAlgo === 'logistic_regression' ? 'Epochs' : 'Estimators / Trees'}
                </label>
                <NumericInput
                  value={trainAlgo === 'logistic_regression' ? epochs : nEstimators}
                  onValueChange={(next) =>
                    trainAlgo === 'logistic_regression' ? setEpochs(next) : setNEstimators(next)
                  }
                  placeholder={trainAlgo === 'logistic_regression' ? '40-500' : '10-80'}
                  className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#3f4e49]">Class Weighting</label>
                <select
                  value={classWeighting}
                  onChange={(e) => setClassWeighting(e.target.value as 'balanced' | 'none')}
                  className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
                >
                  <option value="balanced">Balanced Inverse Freq.</option>
                  <option value="none">Unweighted</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#3f4e49]">Learning Rate</label>
                <NumericInput
                  allowDecimal
                  value={learningRate}
                  onValueChange={setLearningRate}
                  placeholder="0.01-0.5"
                  className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#3f4e49]">Random Seed</label>
                <NumericInput
                  allowNegative
                  value={seed}
                  onValueChange={setSeed}
                  placeholder="42"
                  className="w-full rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-3 py-2 text-[13px]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busyKey === 'train-run'}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#285a4b] py-2.5 text-[13.5px] font-semibold text-[#f8f6f1] hover:bg-[#1e463a] disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {busyKey === 'train-run' ? 'Executing Training Pipeline...' : 'Run Training Pipeline'}
            </button>
          </form>

          {/* Job History & Execution Logs */}
          <div className="lg:col-span-7 space-y-3">
            <h3 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold text-[#1f2c27]">
              Training Jobs & Execution Logs ({jobs.length})
            </h3>
            {jobs.length === 0 ? (
              <div className="rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef] p-8 text-center text-[13px] text-[#5c6a65]">
                No training jobs executed yet. Download a dataset in the Catalogue tab or launch a training run on the left.
              </div>
            ) : (
              <div className="space-y-2.5">
                {jobs.map((job) => {
                  const expanded = expandedJobId === job.id;
                  const statusTextClass =
                    job.status === 'completed'
                      ? 'text-[#225444]'
                      : job.status === 'blocked'
                        ? 'text-[#7b5d1f]'
                        : 'text-[#863f2a]';
                  return (
                    <div
                      key={job.id}
                      className="rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[13.5px] text-[#1f2c27]">
                            {job.datasetName} · <span className="font-['IBM_Plex_Mono'] text-[12px]">{job.algorithm}</span>
                          </div>
                          <div className="text-[11.5px] text-[#5c6a65] font-['IBM_Plex_Mono'] tabular-nums">
                            {new Date(job.startedAt).toLocaleString()} · {job.durationMs ?? 0}ms
                            {job.splitSummary
                              ? ` · Split ${job.splitSummary.trainRows}/${job.splitSummary.valRows}/${job.splitSummary.testRows}`
                              : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[12px] font-bold uppercase ${statusTextClass}`}>{job.status}</span>
                          <button
                            type="button"
                            onClick={() => setExpandedJobId(expanded ? null : job.id)}
                            className="rounded-lg border border-[#cfc9be] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#2a3833]"
                          >
                            {expanded ? 'Hide Logs' : 'View Logs'}
                          </button>
                        </div>
                      </div>
                      {job.blockedReason && (
                        <div className="rounded-xl border border-[#e3d2a4] bg-[#f6efd9] px-3 py-2 text-[12px] text-[#5e4613]">
                          <strong>Blocked Reason:</strong> {job.blockedReason}
                        </div>
                      )}
                      {job.errorMessage && (
                        <div className="rounded-xl border border-[#e3bdb1] bg-[#f6e5df] px-3 py-2 text-[12px] text-[#833d26]">
                          <strong>Error:</strong> {job.errorMessage}
                        </div>
                      )}
                      {expanded && (
                        <div className="rounded-xl border border-[#dad6cd] bg-white p-3 font-['IBM_Plex_Mono'] text-[11px] leading-relaxed text-[#2c3b36] space-y-1">
                          {job.logs.map((line, i) => (
                            <div key={`${job.id}-l-${i}`}>{line}</div>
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
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 3: TRAINED MODELS, METRICS & ACTIVATION GOVERNANCE         */}
      {/* ================================================================= */}
      {subTab === 'models' && (
        <div className="space-y-6">
          <div className="overflow-x-auto rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef]">
            <table className="w-full min-w-[780px] text-left text-[12.5px]">
              <thead className="border-b border-[#dad6cd] bg-[#ebe7de] text-[11px] uppercase tracking-wider text-[#4d5b56]">
                <tr>
                  <th className="px-4 py-3">Model & Version</th>
                  <th className="px-4 py-3">Algorithm</th>
                  <th className="px-4 py-3">Test Accuracy</th>
                  <th className="px-4 py-3">Test ROC-AUC</th>
                  <th className="px-4 py-3">Assessment Link</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Governance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3dfd6]">
                {models.map((m) => (
                  <tr key={m.id} className={selectedModel?.id === m.id ? 'bg-[#edf3ef]' : 'hover:bg-[#f2eee6]'}>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedModelId(m.id)}
                        className="text-left font-semibold text-[#1f2c27] hover:underline"
                      >
                        {m.name}
                      </button>
                      <div className="font-['IBM_Plex_Mono'] text-[11px] text-[#5c6a65]">
                        {m.version} · {new Date(m.createdAt).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-['IBM_Plex_Mono'] text-[11.5px]">{m.algorithm}</td>
                    <td className="px-4 py-3 font-['IBM_Plex_Mono'] tabular-nums font-semibold">
                      {pct(m.metrics.test.accuracy)}
                    </td>
                    <td className="px-4 py-3 font-['IBM_Plex_Mono'] tabular-nums font-semibold text-[#285a4b]">
                      {numFmt(m.metrics.test.rocAuc)}
                    </td>
                    <td className="px-4 py-3 text-[12px]">
                      {m.linkedAssessmentIds.length > 0 ? m.linkedAssessmentIds.join(', ') : 'Research / Standalone'}
                    </td>
                    <td className="px-4 py-3">
                      <div className={m.active ? 'font-bold text-[#225444]' : 'font-medium text-[#5c6a65]'}>
                        {m.active ? 'Active Supplement' : m.validated ? 'Validated (Inactive)' : 'Unvalidated'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedModelId(m.id)}
                          className="whitespace-nowrap rounded-lg border border-[#cfc9be] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#2a3833]"
                        >
                          Metrics
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `mdl-${m.id}` || !m.validated}
                          onClick={() => void handleToggleModelActive(m)}
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-semibold text-white disabled:opacity-40 ${
                            m.active ? 'bg-[#8c4b30] hover:bg-[#713b25]' : 'bg-[#285a4b] hover:bg-[#1e463a]'
                          }`}
                        >
                          <Power className="h-3 w-3" />
                          {m.active ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {models.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#5c6a65]">
                      No trained model checkpoints saved yet. Run a training pipeline first.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {selectedModel && (
            <div className="rounded-2xl border border-[#d7d3c9] bg-[#f8f5ef] p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[#285a4b]">
                    Evaluation Report · {selectedModel.splitStrategy}
                  </div>
                  <h3 className="font-['Plus_Jakarta_Sans'] text-[18px] font-bold text-[#1f2c27]">
                    {selectedModel.name} ({selectedModel.version})
                  </h3>
                  <p className="mt-1 text-[12px] text-[#52605b]">{selectedModel.validationNotes}</p>
                </div>
                <div className="font-['IBM_Plex_Mono'] text-[11px] text-[#55635e] text-right">
                  <div>Artifact: {selectedModel.artifactPath}</div>
                  <div>SHA256: {selectedModel.artifactSha256.slice(0, 16)}</div>
                </div>
              </div>

              {/* Train / Val / Test Comparison Table */}
              <div className="overflow-x-auto rounded-xl border border-[#dad6cd] bg-white">
                <table className="w-full min-w-[680px] text-left text-[12px]">
                  <thead className="border-b border-[#dad6cd] bg-[#ebe7de] text-[10.5px] uppercase tracking-wider text-[#4d5b56]">
                    <tr>
                      <th className="px-3 py-2.5">Split</th>
                      <th className="px-3 py-2.5">Samples</th>
                      <th className="px-3 py-2.5">Accuracy</th>
                      <th className="px-3 py-2.5">Precision</th>
                      <th className="px-3 py-2.5">Sensitivity</th>
                      <th className="px-3 py-2.5">Specificity</th>
                      <th className="px-3 py-2.5">F1 Score</th>
                      <th className="px-3 py-2.5">ROC-AUC</th>
                      <th className="px-3 py-2.5">Brier</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ece8df]">
                    {renderSplitMetricsRow(selectedModel.metrics.train)}
                    {renderSplitMetricsRow(selectedModel.metrics.validation)}
                    {renderSplitMetricsRow(selectedModel.metrics.test)}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {/* Test Confusion Matrix */}
                <div className="rounded-xl border border-[#dad6cd] bg-white p-4">
                  <h4 className="text-[13px] font-bold text-[#1f2c27]">Independent Test Confusion Matrix</h4>
                  <p className="mb-3 text-[11px] text-[#5c6a65]">Rows = Actual Class · Columns = Predicted Class</p>
                  <table className="w-full text-center font-['IBM_Plex_Mono'] text-[12px] tabular-nums border-collapse">
                    <thead>
                      <tr className="border-b border-[#e3dfd6] text-[#5c6a65]">
                        <th className="py-1.5 text-left">Actual \ Pred</th>
                        {selectedModel.metrics.test.confusionMatrix.labels.map((lbl) => (
                          <th key={lbl} className="py-1.5">{lbl}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedModel.metrics.test.confusionMatrix.matrix.map((row, ri) => (
                        <tr key={selectedModel.metrics.test.confusionMatrix.labels[ri]} className="border-b border-[#f0ede6]">
                          <td className="py-2 text-left font-semibold text-[#25342f]">
                            {selectedModel.metrics.test.confusionMatrix.labels[ri]}
                          </td>
                          {row.map((cell, ci) => (
                            <td
                              key={`${ri}-${ci}`}
                              className={`py-2 font-bold ${ri === ci ? 'bg-[#e6f0ea] text-[#1e4b3d]' : 'text-[#7b442d]'}`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Calibration Table */}
                <div className="rounded-xl border border-[#dad6cd] bg-white p-4">
                  <h4 className="text-[13px] font-bold text-[#1f2c27]">Test Calibration Summary</h4>
                  <p className="mb-3 text-[11px] text-[#5c6a65]">
                    Test Log-Loss: <strong className="font-['IBM_Plex_Mono']">{numFmt(selectedModel.metrics.test.logLoss)}</strong> · Test Brier Score:{' '}
                    <strong className="font-['IBM_Plex_Mono']">{numFmt(selectedModel.metrics.test.brierScore)}</strong>
                  </p>
                  <table className="w-full text-left font-['IBM_Plex_Mono'] text-[11.5px] tabular-nums">
                    <thead>
                      <tr className="border-b border-[#e3dfd6] text-[#5c6a65]">
                        <th className="py-1.5">Prob Bin</th>
                        <th className="py-1.5">Count</th>
                        <th className="py-1.5">Mean Pred</th>
                        <th className="py-1.5">Observed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedModel.metrics.test.calibrationBins.map((b) => (
                        <tr key={b.binLabel} className="border-b border-[#f0ede6]">
                          <td className="py-1.5">{b.binLabel}</td>
                          <td className="py-1.5">{b.count}</td>
                          <td className="py-1.5">{pct(b.meanPredicted)}</td>
                          <td className="py-1.5">{pct(b.observedRate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
