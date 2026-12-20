import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import type {
  DatasetAccessRequirement,
  DatasetCatalogEntry,
  DatasetCategory,
  LocalDatasetEvidence,
  MlAlgorithm,
  MlAssessmentSupplement,
  MlOverviewSummary,
  RuntimeCapabilities,
  TrainedModelRecord,
  TrainingHyperparameters,
  TrainingJobRecord,
} from '../src/data/mlTypes.js';
import { VERIFIED_DATASET_CATALOG } from './mlDatasets.js';
import {
  parseAndValidateTabularDataset,
  predictSingleWithArtifact,
  sha256Buffer,
  trainTabularModelPipeline,
  type TrainedArtifactPayload,
} from './mlTrainer.js';

interface PersistedMlStoreShape {
  version: 1;
  updatedAt: string;
  datasetStates: Record<
    string,
    {
      verificationStage: DatasetCatalogEntry['verificationStage'];
      downloaded: boolean;
      validated: boolean;
      trainingReady: boolean;
      localEvidence: LocalDatasetEvidence | null;
    }
  >;
  jobs: TrainingJobRecord[];
  models: TrainedModelRecord[];
}

function resolveMlPaths(): {
  storePath: string;
  mlDir: string;
  datasetsDir: string;
  modelsDir: string;
} {
  const mlDir = process.env.MEDIVISION_ML_DIR
    ? path.resolve(process.env.MEDIVISION_ML_DIR)
    : path.resolve(process.cwd(), 'data', 'ml');
  const storePath = process.env.MEDIVISION_ML_STORE_PATH
    ? path.resolve(process.env.MEDIVISION_ML_STORE_PATH)
    : path.resolve(process.cwd(), 'data', 'ml-store.json');
  return {
    storePath,
    mlDir,
    datasetsDir: path.join(mlDir, 'datasets'),
    modelsDir: path.join(mlDir, 'models'),
  };
}

function isDiskPersistenceDisabled(): boolean {
  return process.env.MEDIVISION_DISABLE_DISK_PERSIST === '1';
}

const memoryStoreCache = new Map<string, PersistedMlStoreShape>();
const memoryDatasetRawTexts = new Map<string, string>();
const memoryArtifacts = new Map<string, TrainedArtifactPayload>();

function createEmptyMlStore(): PersistedMlStoreShape {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    datasetStates: {},
    jobs: [],
    models: [],
  };
}

function loadMlStore(): PersistedMlStoreShape {
  const { storePath } = resolveMlPaths();
  if (isDiskPersistenceDisabled()) {
    let mem = memoryStoreCache.get(storePath);
    if (!mem) {
      mem = createEmptyMlStore();
      memoryStoreCache.set(storePath, mem);
    }
    return mem;
  }

  if (!fs.existsSync(storePath)) {
    return createEmptyMlStore();
  }
  try {
    const raw = fs.readFileSync(storePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedMlStoreShape>;
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      datasetStates: parsed.datasetStates && typeof parsed.datasetStates === 'object' ? parsed.datasetStates : {},
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
      models: Array.isArray(parsed.models) ? parsed.models : [],
    };
  } catch {
    return createEmptyMlStore();
  }
}

function saveMlStore(store: PersistedMlStoreShape): void {
  store.updatedAt = new Date().toISOString();
  const { storePath } = resolveMlPaths();
  if (isDiskPersistenceDisabled()) {
    memoryStoreCache.set(storePath, store);
    return;
  }
  const dir = path.dirname(storePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const tmpPath = `${storePath}.${process.pid}.${Date.now()}.tmp`;
  const payload = JSON.stringify(store, null, 2);
  const fd = fs.openSync(tmpPath, 'w', 0o600);
  try {
    fs.writeSync(fd, payload, 0, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, storePath);
}

let cachedRuntimeCaps: RuntimeCapabilities | null = null;

export function getRuntimeCapabilities(): RuntimeCapabilities {
  if (cachedRuntimeCaps) return cachedRuntimeCaps;

  let pythonVersion: string | null = null;
  let pythonAvailable = false;
  let pytorchAvailable = false;
  let tensorflowAvailable = false;
  let scikitLearnAvailable = false;

  try {
    const out = execFileSync(
      'python3',
      [
        '-c',
        'import sys, importlib.util; print(sys.version.split()[0]); print(int(importlib.util.find_spec("torch") is not None)); print(int(importlib.util.find_spec("tensorflow") is not None)); print(int(importlib.util.find_spec("sklearn") is not None))',
      ],
      { encoding: 'utf8', timeout: 2500 },
    ).trim().split(/\r?\n/);
    if (out.length >= 4) {
      pythonAvailable = true;
      pythonVersion = out[0] || null;
      pytorchAvailable = out[1] === '1';
      tensorflowAvailable = out[2] === '1';
      scikitLearnAvailable = out[3] === '1';
    }
  } catch {
    pythonAvailable = false;
  }

  const gpuAvailable = fs.existsSync('/dev/nvidia0');
  const totalMemoryMb = Math.round(os.totalmem() / (1024 * 1024));
  const freeMemoryMb = Math.round(os.freemem() / (1024 * 1024));

  cachedRuntimeCaps = {
    platform: `${os.platform()} ${os.arch()}`,
    cpuCores: os.cpus().length,
    totalMemoryMb,
    freeMemoryMb,
    gpuAvailable,
    pythonAvailable,
    pythonVersion,
    pytorchAvailable,
    tensorflowAvailable,
    scikitLearnAvailable,
    inProcessTabularEngine: true,
    externalInferenceRemoved: true,
    imagingTrainingNote:
      gpuAvailable && pytorchAvailable
        ? 'GPU + PyTorch available for medical imaging CNN fine-tuning.'
        : 'CPU-only container without PyTorch/TensorFlow GPU acceleration; tabular ML runs natively in-process while medical imaging CNN training stays honestly blocked until GPU/image archives are provisioned.',
  };
  return cachedRuntimeCaps;
}

export function resetMlMemoryStateForTests(): void {
  memoryStoreCache.clear();
  memoryDatasetRawTexts.clear();
  memoryArtifacts.clear();
}

export function getMergedDatasets(): DatasetCatalogEntry[] {
  const store = loadMlStore();
  return VERIFIED_DATASET_CATALOG.map((base) => {
    const state = store.datasetStates[base.id];
    if (!state) return { ...base };

    let downloaded = state.downloaded;
    let validated = state.validated;
    let trainingReady = state.trainingReady;
    let verificationStage = state.verificationStage;
    let localEvidence = state.localEvidence;

    if (downloaded && localEvidence) {
      if (isDiskPersistenceDisabled()) {
        if (!memoryDatasetRawTexts.has(base.id)) {
          downloaded = false;
          validated = false;
          trainingReady = false;
          verificationStage = base.verificationStage;
          localEvidence = null;
        }
      } else {
        const absFile = path.resolve(process.cwd(), localEvidence.localFilePath);
        if (!fs.existsSync(absFile)) {
          downloaded = false;
          validated = false;
          trainingReady = false;
          verificationStage = base.verificationStage;
          localEvidence = null;
        }
      }
    }

    return {
      ...base,
      downloaded,
      validated,
      trainingReady,
      verificationStage,
      localEvidence,
    };
  });
}

export function listFilteredDatasets(filters?: {
  q?: string;
  category?: DatasetCategory | 'ALL';
  access?: DatasetAccessRequirement | 'ALL';
  stage?: string;
  suitableOnly?: boolean;
}): DatasetCatalogEntry[] {
  const all = getMergedDatasets();
  const q = filters?.q?.trim().toLowerCase() ?? '';
  return all.filter((d) => {
    if (filters?.category && filters.category !== 'ALL' && d.category !== filters.category) return false;
    if (filters?.access && filters.access !== 'ALL' && d.accessRequirement !== filters.access) return false;
    if (filters?.suitableOnly && !d.suitableForTraining) return false;
    if (filters?.stage && filters.stage !== 'ALL') {
      if (filters.stage === 'downloaded' && !d.downloaded) return false;
      else if (filters.stage === 'validated' && !d.validated) return false;
      else if (filters.stage === 'training_ready' && !d.trainingReady) return false;
      else if (
        filters.stage !== 'downloaded' &&
        filters.stage !== 'validated' &&
        filters.stage !== 'training_ready' &&
        d.verificationStage !== filters.stage
      ) {
        return false;
      }
    }
    if (q) {
      const hay = `${d.name} ${d.key} ${d.category} ${d.medicalApplication} ${d.modality} ${d.sourceOrganization} ${d.targetLabels} ${d.license}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function listTrainingJobs(): TrainingJobRecord[] {
  const store = loadMlStore();
  return [...store.jobs].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function listTrainedModels(): TrainedModelRecord[] {
  const store = loadMlStore();
  return [...store.models].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getMlOverviewSummary(): MlOverviewSummary {
  const datasets = getMergedDatasets();
  const jobs = listTrainingJobs();
  const models = listTrainedModels();
  const caps = getRuntimeCapabilities();

  const verifiedStages = new Set(['verified', 'accessible', 'downloaded', 'validated', 'training_ready']);
  const accessibleStages = new Set(['accessible', 'downloaded', 'validated', 'training_ready']);

  return {
    totalIdentified: datasets.length,
    verifiedCount: datasets.filter((d) => verifiedStages.has(d.verificationStage)).length,
    accessibleCount: datasets.filter((d) => accessibleStages.has(d.verificationStage)).length,
    downloadedCount: datasets.filter((d) => d.downloaded).length,
    validatedCount: datasets.filter((d) => d.validated).length,
    trainingReadyCount: datasets.filter((d) => d.trainingReady).length,
    medicalImagingCount: datasets.filter((d) => d.category === 'Medical Imaging').length,
    riskPredictionCount: datasets.filter((d) => d.category === 'Healthcare Risk Prediction').length,
    researchDatasetCount: datasets.filter((d) => d.category === 'Healthcare Research').length,
    totalJobs: jobs.length,
    completedJobs: jobs.filter((j) => j.status === 'completed').length,
    blockedJobs: jobs.filter((j) => j.status === 'blocked').length,
    failedJobs: jobs.filter((j) => j.status === 'failed').length,
    trainedModelsCount: models.length,
    validatedModelsCount: models.filter((m) => m.validated).length,
    activeModelsCount: models.filter((m) => m.active && m.validated).length,
    runtimeCapabilities: caps,
  };
}

function validateAndPersistDatasetContent(
  dataset: DatasetCatalogEntry,
  rawText: string,
): { ok: true; dataset: DatasetCatalogEntry } | { ok: false; error: string } {
  if (!dataset.tabularSchema) {
    return {
      ok: false,
      error: `Dataset "${dataset.name}" does not have a structured tabular schema for in-process CSV validation.`,
    };
  }

  let parsed;
  try {
    parsed = parseAndValidateTabularDataset(rawText, dataset.tabularSchema);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Dataset failed schema validation.',
    };
  }

  const now = new Date().toISOString();
  const buf = Buffer.from(rawText, 'utf8');
  const hash = sha256Buffer(buf);
  const { datasetsDir } = resolveMlPaths();
  const fileName = `${dataset.key}.csv`;
  const absPath = path.join(datasetsDir, fileName);
  const relPath = path.relative(process.cwd(), absPath);

  if (isDiskPersistenceDisabled()) {
    memoryDatasetRawTexts.set(dataset.id, rawText);
  } else {
    if (!fs.existsSync(datasetsDir)) {
      fs.mkdirSync(datasetsDir, { recursive: true, mode: 0o700 });
    }
    fs.writeFileSync(absPath, buf, { mode: 0o600 });
  }

  const evidence: LocalDatasetEvidence = {
    localFilePath: relPath,
    fileSizeBytes: buf.byteLength,
    sha256: hash,
    downloadedAt: now,
    validatedAt: now,
    parsedRows: parsed.rows.length,
    featureCount: parsed.featureNames.length,
    targetColumn: parsed.targetColumn,
    missingValueCount: parsed.missingValueCount,
    classDistribution: parsed.classDistribution,
    patientGroupCount: parsed.patientGroupCount,
    validationWarnings: parsed.warnings,
  };

  const store = loadMlStore();
  store.datasetStates[dataset.id] = {
    verificationStage: 'training_ready',
    downloaded: true,
    validated: true,
    trainingReady: true,
    localEvidence: evidence,
  };
  saveMlStore(store);

  const updated = getMergedDatasets().find((d) => d.id === dataset.id)!;
  return { ok: true, dataset: updated };
}

export async function downloadAndValidateDataset(
  datasetId: string,
): Promise<{ ok: true; dataset: DatasetCatalogEntry } | { ok: false; status: number; error: string }> {
  const dataset = getMergedDatasets().find((d) => d.id === datasetId || d.key === datasetId);
  if (!dataset) {
    return { ok: false, status: 404, error: 'Dataset not found in catalog.' };
  }

  if (dataset.accessRequirement === 'credentialed_dua') {
    return {
      ok: false,
      status: 400,
      error: `${dataset.name} requires credentialed Data Use Agreement (DUA) approval at ${dataset.sourceOrganization} and cannot be auto-downloaded.`,
    };
  }
  if (dataset.accessRequirement === 'registration_required') {
    return {
      ok: false,
      status: 400,
      error: `${dataset.name} requires portal registration / license acceptance at ${dataset.sourceUrl} before manual import.`,
    };
  }
  if (!dataset.directDownloadUrl || !dataset.tabularSchema) {
    return {
      ok: false,
      status: 400,
      error: `${dataset.name} (${dataset.format}) is not available as a lightweight direct tabular CSV download in this container. ${dataset.suitabilityReason}`,
    };
  }

  try {
    const res = await fetch(dataset.directDownloadUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(15000),
      headers: { Accept: 'text/csv, text/plain, */*' },
    });
    if (!res.ok) {
      return {
        ok: false,
        status: 502,
        error: `Official source returned HTTP ${res.status} while downloading ${dataset.name}.`,
      };
    }
    const contentLength = Number(res.headers.get('content-length') ?? 0);
    if (contentLength > 15 * 1024 * 1024) {
      return {
        ok: false,
        status: 400,
        error: `Remote dataset exceeds 15 MB direct download safety limit.`,
      };
    }
    const rawText = await res.text();
    if (/^\s*<!doctype html|<html/i.test(rawText.slice(0, 200))) {
      return {
        ok: false,
        status: 502,
        error: `Source returned HTML instead of tabular data; download skipped.`,
      };
    }
    const saved = validateAndPersistDatasetContent(dataset, rawText);
    if (!saved.ok) {
      return { ok: false, status: 400, error: saved.error };
    }
    return { ok: true, dataset: saved.dataset };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: `Network download failed for ${dataset.name}: ${err instanceof Error ? err.message : 'unknown error'}`,
    };
  }
}

export function importTabularDatasetCsv(
  datasetId: string,
  rawCsvText: string,
): { ok: true; dataset: DatasetCatalogEntry } | { ok: false; status: number; error: string } {
  const dataset = getMergedDatasets().find((d) => d.id === datasetId || d.key === datasetId);
  if (!dataset) {
    return { ok: false, status: 404, error: 'Dataset not found in catalog.' };
  }
  if (!dataset.tabularSchema) {
    return {
      ok: false,
      status: 400,
      error: `${dataset.name} is an ${dataset.modality} dataset without an in-process tabular CSV schema.`,
    };
  }
  if (!rawCsvText || rawCsvText.trim().length < 50) {
    return { ok: false, status: 400, error: 'CSV content is empty or too short.' };
  }
  const saved = validateAndPersistDatasetContent(dataset, rawCsvText);
  if (!saved.ok) {
    return { ok: false, status: 400, error: saved.error };
  }
  return { ok: true, dataset: saved.dataset };
}

function readDatasetRawContent(dataset: DatasetCatalogEntry): string | null {
  if (!dataset.downloaded || !dataset.localEvidence) return null;
  if (isDiskPersistenceDisabled()) {
    return memoryDatasetRawTexts.get(dataset.id) ?? null;
  }
  const absPath = path.resolve(process.cwd(), dataset.localEvidence.localFilePath);
  if (!fs.existsSync(absPath)) return null;
  return fs.readFileSync(absPath, 'utf8');
}

function loadArtifactByModel(model: TrainedModelRecord): TrainedArtifactPayload | null {
  if (isDiskPersistenceDisabled()) {
    return memoryArtifacts.get(model.id) ?? null;
  }
  const absPath = path.resolve(process.cwd(), model.artifactPath);
  if (!fs.existsSync(absPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(absPath, 'utf8')) as TrainedArtifactPayload;
  } catch {
    return null;
  }
}

export function runTrainingJob(params: {
  datasetId: string;
  algorithm: MlAlgorithm;
  hyperparameters?: Partial<TrainingHyperparameters>;
}): { ok: true; job: TrainingJobRecord; model?: TrainedModelRecord } | { ok: false; status: number; error: string } {
  const dataset = getMergedDatasets().find((d) => d.id === params.datasetId || d.key === params.datasetId);
  if (!dataset) {
    return { ok: false, status: 404, error: 'Dataset not found in catalog.' };
  }

  const startedAt = new Date().toISOString();
  const startMs = Date.now();
  const hp: TrainingHyperparameters = {
    testFraction: Math.min(0.3, Math.max(0.1, Number(params.hyperparameters?.testFraction ?? 0.15))),
    valFraction: Math.min(0.25, Math.max(0.1, Number(params.hyperparameters?.valFraction ?? 0.15))),
    learningRate: Number(params.hyperparameters?.learningRate ?? (params.algorithm === 'gradient_boosting' ? 0.08 : 0.12)),
    epochs: Math.min(500, Math.max(40, Number(params.hyperparameters?.epochs ?? 260))),
    l2Penalty: Math.min(1, Math.max(0, Number(params.hyperparameters?.l2Penalty ?? 0.01))),
    nEstimators: Math.min(80, Math.max(10, Number(params.hyperparameters?.nEstimators ?? (params.algorithm === 'gradient_boosting' ? 40 : 28)))),
    maxDepth: Math.min(10, Math.max(2, Number(params.hyperparameters?.maxDepth ?? (params.algorithm === 'gradient_boosting' ? 3 : 6)))),
    minSamplesLeaf: Math.min(20, Math.max(1, Number(params.hyperparameters?.minSamplesLeaf ?? 3))),
    classWeighting: params.hyperparameters?.classWeighting === 'none' ? 'none' : 'balanced',
    seed: Number.isFinite(Number(params.hyperparameters?.seed)) ? Number(params.hyperparameters?.seed) : 42,
  };

  const caps = getRuntimeCapabilities();
  const isImaging = dataset.category === 'Medical Imaging' || params.algorithm.startsWith('cnn_');

  if (isImaging) {
    const reasons: string[] = [];
    if (!dataset.downloaded) reasons.push('Imaging dataset archive has not been downloaded/unpacked locally.');
    if (!caps.gpuAvailable) reasons.push('No CUDA GPU detected (container has CPU-only compute and 4 GB RAM).');
    if (!caps.pytorchAvailable) reasons.push('PyTorch / torchvision is not installed in the container Python runtime.');

    const blockedJob: TrainingJobRecord = {
      id: `job-${crypto.randomBytes(5).toString('hex')}`,
      datasetId: dataset.id,
      datasetKey: dataset.key,
      datasetName: dataset.name,
      category: dataset.category,
      algorithm: params.algorithm,
      status: 'blocked',
      blockedReason: reasons.join(' '),
      startedAt,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startMs,
      hyperparameters: hp,
      logs: [
        `[check] Requested imaging pipeline (${params.algorithm}) on ${dataset.name}.`,
        `[check] GPU available: ${caps.gpuAvailable}; PyTorch available: ${caps.pytorchAvailable}; Dataset downloaded: ${dataset.downloaded}.`,
        `[blocked] ${reasons.join(' ')}`,
      ],
    };
    const store = loadMlStore();
    store.jobs.unshift(blockedJob);
    saveMlStore(store);
    return { ok: true, job: blockedJob };
  }

  if (!dataset.tabularSchema || dataset.supportedTaskType === 'research_reference') {
    const blockedJob: TrainingJobRecord = {
      id: `job-${crypto.randomBytes(5).toString('hex')}`,
      datasetId: dataset.id,
      datasetKey: dataset.key,
      datasetName: dataset.name,
      category: dataset.category,
      algorithm: params.algorithm,
      status: 'blocked',
      blockedReason: `${dataset.name} is classified as a reference corpus (${dataset.suitabilityReason}) and has no supervised tabular target schema.`,
      startedAt,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startMs,
      hyperparameters: hp,
      logs: [`[blocked] ${dataset.name} is reference-only and cannot be fit with a supervised tabular classifier.`],
    };
    const store = loadMlStore();
    store.jobs.unshift(blockedJob);
    saveMlStore(store);
    return { ok: true, job: blockedJob };
  }

  const rawText = readDatasetRawContent(dataset);
  if (!rawText || !dataset.downloaded || !dataset.validated) {
    return {
      ok: false,
      status: 400,
      error: `Dataset "${dataset.name}" has not been downloaded and validated locally yet. Download or import CSV data before training.`,
    };
  }

  const store = loadMlStore();
  const priorVersions = store.models.filter((m) => m.datasetId === dataset.id).length;
  const version = `v1.${priorVersions}.0`;
  const modelId = `mdl-${dataset.key.replace(/_/g, '-')}-${params.algorithm.replace(/_/g, '')}-${crypto.randomBytes(3).toString('hex')}`;
  const jobId = `job-${crypto.randomBytes(5).toString('hex')}`;

  try {
    const trainAlgo = params.algorithm as 'logistic_regression' | 'random_forest' | 'gradient_boosting';
    const result = trainTabularModelPipeline({
      dataset,
      rawCsvText: rawText,
      algorithm: trainAlgo,
      hyperparameters: hp,
      modelId,
    });

    const { modelsDir } = resolveMlPaths();
    const artifactAbsPath = path.join(modelsDir, `${modelId}.json`);
    const artifactRelPath = path.relative(process.cwd(), artifactAbsPath);
    const serialized = JSON.stringify(result.artifact);
    const artifactSha256 = sha256Buffer(serialized);

    if (isDiskPersistenceDisabled()) {
      memoryArtifacts.set(modelId, result.artifact);
    } else {
      if (!fs.existsSync(modelsDir)) {
        fs.mkdirSync(modelsDir, { recursive: true, mode: 0o700 });
      }
      fs.writeFileSync(artifactAbsPath, serialized, { mode: 0o600 });
    }

    const testOk = result.metrics.test.sampleCount >= 5;
    const algoLabel =
      trainAlgo === 'logistic_regression'
        ? 'Logistic Regression'
        : trainAlgo === 'random_forest'
          ? 'Random Forest'
          : 'Gradient Boosting';

    const modelRecord: TrainedModelRecord = {
      id: modelId,
      name: `${dataset.name} · ${algoLabel}`,
      datasetId: dataset.id,
      datasetKey: dataset.key,
      datasetName: dataset.name,
      taskType: dataset.supportedTaskType === 'tabular_multiclass' ? 'tabular_multiclass' : 'tabular_binary',
      algorithm: trainAlgo,
      version,
      createdAt: new Date().toISOString(),
      artifactPath: artifactRelPath,
      artifactSha256,
      validated: testOk,
      active: false,
      validationNotes: testOk
        ? `Validated on ${result.metrics.test.sampleCount} independent holdout test records using ${result.splitSummary.strategy}.`
        : 'Holdout test split has fewer than 5 samples; activation blocked.',
      features: result.artifact.featureNames,
      targetColumn: dataset.tabularSchema.targetColumn,
      classLabels: result.artifact.classLabels,
      linkedAssessmentIds: (dataset.tabularSchema.linkedAssessments ?? []).map((l) => l.assessmentId),
      hyperparameters: hp,
      splitStrategy: result.splitSummary.strategy,
      metrics: result.metrics,
    };

    const jobRecord: TrainingJobRecord = {
      id: jobId,
      datasetId: dataset.id,
      datasetKey: dataset.key,
      datasetName: dataset.name,
      category: dataset.category,
      algorithm: trainAlgo,
      status: 'completed',
      startedAt,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startMs,
      hyperparameters: hp,
      splitSummary: result.splitSummary,
      logs: result.logs,
      modelId: modelRecord.id,
    };

    store.jobs.unshift(jobRecord);
    store.models.unshift(modelRecord);
    saveMlStore(store);
    return { ok: true, job: jobRecord, model: modelRecord };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Training run failed unexpectedly.';
    const failedJob: TrainingJobRecord = {
      id: jobId,
      datasetId: dataset.id,
      datasetKey: dataset.key,
      datasetName: dataset.name,
      category: dataset.category,
      algorithm: params.algorithm,
      status: 'failed',
      errorMessage: msg,
      startedAt,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startMs,
      hyperparameters: hp,
      logs: [`[error] ${msg}`],
    };
    store.jobs.unshift(failedJob);
    saveMlStore(store);
    return { ok: false, status: 400, error: msg };
  }
}

export function setTrainedModelActive(
  modelId: string,
  active: boolean,
): { ok: true; model: TrainedModelRecord } | { ok: false; status: number; error: string } {
  const store = loadMlStore();
  const idx = store.models.findIndex((m) => m.id === modelId);
  if (idx === -1) {
    return { ok: false, status: 404, error: 'Trained model not found.' };
  }

  const target = store.models[idx];
  if (active) {
    if (!target.validated) {
      return { ok: false, status: 400, error: 'Unvalidated models cannot be activated.' };
    }
    const artifact = loadArtifactByModel(target);
    if (!artifact) {
      return { ok: false, status: 400, error: 'Model artifact file is missing from local storage.' };
    }
    // Keep at most one active experimental checkpoint per linked assessment ID
    if (target.linkedAssessmentIds.length > 0) {
      const linkedSet = new Set(target.linkedAssessmentIds);
      for (const other of store.models) {
        if (other.id !== target.id && other.active && other.linkedAssessmentIds.some((a) => linkedSet.has(a))) {
          other.active = false;
        }
      }
    }
  }

  target.active = active;
  saveMlStore(store);
  return { ok: true, model: target };
}

export function evaluateActiveMlModelForAssessment(
  assessmentId: string,
  inputs: Record<string, unknown>,
): MlAssessmentSupplement {
  const store = loadMlStore();
  const activeModel = store.models.find(
    (m) => m.active && m.validated && m.linkedAssessmentIds.includes(assessmentId),
  );
  if (!activeModel) {
    return {
      available: false,
      status: 'inactive',
      badge: 'Rule-Based Only',
      disclaimer:
        'Assessment uses transparent clinical guideline rules only. No experimental ML checkpoint is currently activated for this category.',
    };
  }

  const dataset = VERIFIED_DATASET_CATALOG.find((d) => d.id === activeModel.datasetId);
  const linkDef = dataset?.tabularSchema?.linkedAssessments?.find((l) => l.assessmentId === assessmentId);
  const artifact = loadArtifactByModel(activeModel);

  if (!linkDef || !artifact) {
    return {
      available: false,
      status: 'inactive',
      badge: 'Rule-Based Only',
      disclaimer: 'Active ML checkpoint could not be mapped safely; displaying transparent rule-based assessment only.',
    };
  }

  const mappedFeatures: Record<string, string | number | boolean> = {};
  const featuresMapped: { feature: string; value: string }[] = [];

  for (const map of linkDef.featureMappings) {
    const raw = inputs[map.assessmentInputKey];
    if (raw === undefined || raw === null) continue;
    let resolved: string | number | boolean = String(raw);
    if (map.transform === 'boolean_to_binary') {
      const flag = raw === true || raw === 'true' || raw === 1 || raw === '1';
      resolved = flag ? 1 : 0;
    } else if (typeof raw === 'number' || Number.isFinite(Number(raw))) {
      resolved = Number(raw);
    }
    mappedFeatures[map.featureName] = resolved;
    featuresMapped.push({ feature: map.featureName, value: String(resolved) });
  }

  const pred = predictSingleWithArtifact(artifact, mappedFeatures);
  const riskBand: 'low' | 'moderate' | 'elevated' =
    pred.probabilityPercent < 25 ? 'low' : pred.probabilityPercent < 55 ? 'moderate' : 'elevated';

  return {
    available: true,
    status: 'active_experimental_ml',
    badge: 'Experimental Validated ML Estimate',
    modelId: activeModel.id,
    modelName: activeModel.name,
    algorithm: activeModel.algorithm,
    version: activeModel.version,
    datasetName: activeModel.datasetName,
    testRocAuc: activeModel.metrics.test.rocAuc,
    testAccuracy: activeModel.metrics.test.accuracy,
    estimatedProbabilityPercent: pred.probabilityPercent,
    riskBand,
    featuresMapped,
    disclaimer:
      'Experimental tabular ML checkpoint trained on public research cohort data (partial feature mapping; unmapped covariates use cohort medians). Educational comparison only — not a medical diagnosis.',
  };
}
