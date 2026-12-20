import {
  IMAGING_CATALOGUE,
  validateMedicalImageMeta,
  sanitizeFileName,
  type ImagingModality,
} from '../src/lib/imageValidation.js';
import type { RiskModelType } from '../src/lib/riskLogic.js';
import { getMlOverviewSummary, listTrainedModels } from './mlStore.js';

export type LocalMlMode = 'self_contained_tabular_ready' | 'self_contained_awaiting_training';

export interface LocalMlHealthSnapshot {
  mode: LocalMlMode;
  selfContained: true;
  externalInferenceRemoved: true;
  statusLabel: string;
  message: string;
  checkedAt: string;
  artifacts: Record<string, boolean>;
  overview: ReturnType<typeof getMlOverviewSummary>;
  imaging: Record<
    ImagingModality,
    { available: boolean; statusLabel: string; artifactKey: string; reason: string }
  >;
  risk: Record<
    RiskModelType,
    { available: boolean; statusLabel: string; artifactKey: string; modelId?: string; reason: string }
  >;
}

export interface InspectionResponse {
  status: 'local_quality_only' | 'awaiting_imaging_model';
  fileName: string;
  modality: ImagingModality;
  modalityLabel: string;
  anatomicalRegion: string;
  validation: ReturnType<typeof validateMedicalImageMeta>;
  preprocessingPipeline: { step: string; detail: string }[];
  qualityChecklist: string[];
  educationalGuide: string[];
  modelInfo: {
    expectedModel: string;
    dataset: string;
    checkpointPresent: boolean;
    modelActive: boolean;
    statusLabel: string;
  };
  notice: string;
  predictions: null;
}

export const IMAGING_ARTIFACT_KEYS: Record<ImagingModality, string> = {
  chest_xray: 'chestxray_densenet121',
  dermatoscopy: 'ham10000_effnet',
  retinal_fundus: 'retinal_effnet_b3',
  brain_mri: 'brain_mri_unet',
  musculoskeletal_xray: 'msk_densenet169',
  mammography: 'mammography_resnet50',
};

export const RISK_ASSESSMENT_KEY_MAP: Record<RiskModelType, string> = {
  heart_disease: 'heart_disease',
  diabetes: 'type2_diabetes',
  hypertension: 'hypertension',
  respiratory_wellness: 'respiratory_health',
  vitality_index: 'sleep_wellness',
};

/**
 * Self-contained local ML engine status checker.
 * Evaluates actual trained, validated, and activated checkpoints stored locally on disk.
 * Never depends on an external inference service URL and never fabricates model readiness.
 */
export async function getMlServiceStatus(): Promise<LocalMlHealthSnapshot> {
  const checkedAt = new Date().toISOString();
  const overview = getMlOverviewSummary();
  const models = listTrainedModels();

  const artifacts: Record<string, boolean> = {};
  for (const m of models) {
    artifacts[m.id] = m.validated;
  }

  const imaging = {} as LocalMlHealthSnapshot['imaging'];
  for (const modality of Object.keys(IMAGING_ARTIFACT_KEYS) as ImagingModality[]) {
    const artifactKey = IMAGING_ARTIFACT_KEYS[modality];
    const activeImagingModel = models.find(
      (m) => m.active && m.validated && m.taskType.startsWith('imaging_'),
    );
    imaging[modality] = activeImagingModel
      ? {
          available: true,
          statusLabel: `Validated local checkpoint active (${activeImagingModel.version})`,
          artifactKey,
          reason: `Trained locally on ${activeImagingModel.datasetName}.`,
        }
      : {
          available: false,
          statusLabel: 'Imaging CNN training blocked / awaiting GPU & dataset archive',
          artifactKey,
          reason:
            'No trained medical imaging CNN checkpoint exists in this CPU-only container. Client-side pixel exposure, contrast, and sharpness checks remain active.',
        };
  }

  const risk = {} as LocalMlHealthSnapshot['risk'];
  for (const riskType of Object.keys(RISK_ASSESSMENT_KEY_MAP) as RiskModelType[]) {
    const assessmentId = RISK_ASSESSMENT_KEY_MAP[riskType];
    const activeModel = models.find(
      (m) => m.active && m.validated && m.linkedAssessmentIds.includes(assessmentId),
    );
    const trainedUnactivated = models.find(
      (m) => m.validated && !m.active && m.linkedAssessmentIds.includes(assessmentId),
    );

    if (activeModel) {
      risk[riskType] = {
        available: true,
        statusLabel: `Validated local ML supplement active (${activeModel.version})`,
        artifactKey: activeModel.id,
        modelId: activeModel.id,
        reason: `${activeModel.name} is active alongside transparent guideline calculators (Test ROC-AUC: ${activeModel.metrics.test.rocAuc ?? 'n/a'}).`,
      };
    } else if (trainedUnactivated) {
      risk[riskType] = {
        available: false,
        statusLabel: 'Trained & validated — awaiting Admin activation',
        artifactKey: trainedUnactivated.id,
        modelId: trainedUnactivated.id,
        reason: `${trainedUnactivated.name} is evaluated on disk (${trainedUnactivated.version}) but not yet activated; rule-based calculator remains active.`,
      };
    } else {
      risk[riskType] = {
        available: false,
        statusLabel: 'Rule-based baseline active (no ML model activated)',
        artifactKey: assessmentId,
        reason: 'Using transparent clinical guideline formulas. Train and activate a validated tabular checkpoint in the Admin ML console to enable experimental ML estimates.',
      };
    }
  }

  const hasActiveOrTrained = overview.validatedModelsCount > 0;
  const mode: LocalMlMode = hasActiveOrTrained
    ? 'self_contained_tabular_ready'
    : 'self_contained_awaiting_training';

  const statusLabel =
    overview.activeModelsCount > 0
      ? `Self-contained ML engine active (${overview.activeModelsCount} validated model${overview.activeModelsCount === 1 ? '' : 's'} enabled)`
      : overview.validatedModelsCount > 0
        ? `Self-contained ML engine ready (${overview.validatedModelsCount} evaluated model${overview.validatedModelsCount === 1 ? '' : 's'}, awaiting activation)`
        : 'Self-contained ML engine ready (no checkpoints trained yet)';

  const message =
    'All dataset verification, preprocessing, training, and tabular risk inference execute natively inside MediVision AI with no external inference URL dependency. Transparent rule-based clinical calculators remain the primary assessment baseline; medical imaging CNN training requires GPU hardware and downloaded image archives.';

  return {
    mode,
    selfContained: true,
    externalInferenceRemoved: true,
    statusLabel,
    message,
    checkedAt,
    artifacts,
    overview,
    imaging,
    risk,
  };
}

export async function inspectMedicalImage(payload: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  widthPx: number;
  heightPx: number;
  modality: ImagingModality;
}): Promise<InspectionResponse> {
  const safeName = sanitizeFileName(payload.fileName);
  const entry = IMAGING_CATALOGUE.find((m) => m.id === payload.modality) ?? IMAGING_CATALOGUE[0];
  const validation = validateMedicalImageMeta({
    fileName: safeName,
    mimeType: payload.mimeType,
    sizeBytes: payload.sizeBytes,
    widthPx: payload.widthPx,
    heightPx: payload.heightPx,
    modality: payload.modality,
  });

  const mlStatus = await getMlServiceStatus();
  const modalityState = mlStatus.imaging[payload.modality];
  const [w, h, c] = entry.targetTensorShape;

  const preprocessingPipeline = [
    { step: '1. Format & Resolution Check', detail: `Validated ${payload.widthPx}×${payload.heightPx}px ${payload.mimeType}` },
    { step: '2. Spatial Standardization', detail: `Prepared target input frame ${w}×${h}×${c}` },
    { step: '3. Intensity Normalization', detail: 'Linear luminance scaling [0, 1] with balanced exposure check' },
    { step: '4. Local Model Gate', detail: modalityState.statusLabel },
  ];

  const note =
    'Automated medical image disease classification is unavailable because no trained imaging CNN checkpoint is loaded in this CPU-only container. Client-side exposure, contrast, sharpness, and histogram quality checks remain active.';

  return {
    status: 'local_quality_only',
    fileName: safeName,
    modality: payload.modality,
    modalityLabel: entry.label,
    anatomicalRegion: entry.anatomicalRegion,
    validation,
    preprocessingPipeline,
    qualityChecklist: entry.qualityChecklist,
    educationalGuide: entry.educationalGuide,
    modelInfo: {
      expectedModel: entry.recommendedArchitecture,
      dataset: entry.referenceDataset,
      checkpointPresent: false,
      modelActive: false,
      statusLabel: modalityState.statusLabel,
    },
    notice: note,
    predictions: null,
  };
}
