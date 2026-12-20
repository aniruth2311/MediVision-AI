export type ImagingModality =
  | 'chest_xray'
  | 'dermatoscopy'
  | 'retinal_fundus'
  | 'brain_mri'
  | 'musculoskeletal_xray'
  | 'mammography';

export interface ModalityCatalogEntry {
  id: ImagingModality;
  label: string;
  anatomicalRegion: string;
  referenceDataset: string;
  recommendedArchitecture: string;
  targetTensorShape: [number, number, number];
  modelActive: boolean;
  statusLabel: string;
  qualityChecklist: string[];
  educationalGuide: string[];
}

export const IMAGING_CATALOGUE: ModalityCatalogEntry[] = [
  {
    id: 'chest_xray',
    label: 'Chest Radiograph (X-Ray)',
    anatomicalRegion: 'Thorax · Lungs & Heart',
    referenceDataset: 'NIH ChestX-ray14',
    recommendedArchitecture: 'DenseNet-121 (224×224)',
    targetTensorShape: [224, 224, 3],
    modelActive: false,
    statusLabel: 'Awaiting Evaluated Model',
    qualityChecklist: [
      'Adequate inspiratory depth (8–10 posterior ribs visible)',
      'Symmetric clavicles confirming minimal rotation',
      'Balanced exposure showing spine faintly behind heart silhouette',
    ],
    educationalGuide: [
      'Clinicians evaluate tracheal midline alignment, lung field lucency, costophrenic angles, and cardiothoracic ratio.',
      'Low contrast or overexposed images can obscure subtle consolidations or pleural effusions.',
    ],
  },
  {
    id: 'dermatoscopy',
    label: 'Skin Dermatoscopy',
    anatomicalRegion: 'Dermatology · Pigmented Lesions',
    referenceDataset: 'HAM10000',
    recommendedArchitecture: 'EfficientNet-B0 (224×224)',
    targetTensorShape: [224, 224, 3],
    modelActive: false,
    statusLabel: 'Awaiting Evaluated Model',
    qualityChecklist: [
      'Even illumination without harsh glare or shadows',
      'Sharp lesion boundary focus across the full pigmented area',
      'Neutral color balance for reliable pigment comparison',
    ],
    educationalGuide: [
      'Dermatologists review the ABCDE criteria: Asymmetry, Border irregularity, Color variation, Diameter, and Evolution.',
      'Automated scoring always requires clinical correlation and biopsy confirmation when warranted.',
    ],
  },
  {
    id: 'retinal_fundus',
    label: 'Retinal Fundus',
    anatomicalRegion: 'Ophthalmology · Posterior Pole',
    referenceDataset: 'EyePACS / APTOS 2019',
    recommendedArchitecture: 'EfficientNet-B3 (384×384)',
    targetTensorShape: [384, 384, 3],
    modelActive: false,
    statusLabel: 'Awaiting Evaluated Model',
    qualityChecklist: [
      'Clear visibility of optic disc and macular center',
      'Minimal peripheral lens haze or flash reflection',
      'Distinct retinal vessel branching contrast',
    ],
    educationalGuide: [
      'Clinicians inspect vascular caliber, microaneurysms, cotton-wool spots, and optic cup-to-disc ratio.',
      'Blurry illumination drastically reduces sensitivity for small exudates or early vascular changes.',
    ],
  },
  {
    id: 'brain_mri',
    label: 'Brain MRI Slice',
    anatomicalRegion: 'Neurology · Cranial Structures',
    referenceDataset: 'BraTS / IXI Public Archive',
    recommendedArchitecture: '3D ResNet / 2.5D U-Net (256×256)',
    targetTensorShape: [256, 256, 3],
    modelActive: false,
    statusLabel: 'Awaiting Evaluated Model',
    qualityChecklist: [
      'Sharp gray-white matter tissue differentiation',
      'Absence of motion banding or ringing artifacts',
      'Consistent axial, sagittal, or coronal slice orientation',
    ],
    educationalGuide: [
      'Neuroradiologists compare bilateral symmetry across ventricles, cortical sulci, midline shift, and intensity patterns across T1/T2/FLAIR sequences.',
      'Single 2D slices do not replace multi-sequence volumetric review.',
    ],
  },
  {
    id: 'musculoskeletal_xray',
    label: 'Musculoskeletal X-Ray',
    anatomicalRegion: 'Orthopedics · Joints & Long Bones',
    referenceDataset: 'MURA / Osteoarthritis Initiative',
    recommendedArchitecture: 'DenseNet-169 (224×224)',
    targetTensorShape: [224, 224, 3],
    modelActive: false,
    statusLabel: 'Awaiting Evaluated Model',
    qualityChecklist: [
      'Complete cortical bone outline visible within frame margins',
      'Joint space symmetry unobstructed by motion blur',
      'Appropriate contrast distinguishing soft tissue from cortex',
    ],
    educationalGuide: [
      'Evaluation focuses on cortical continuity, joint space narrowing, osteophytes, subchondral sclerosis, and alignment.',
      'Orthogonal views (AP and lateral) are standard to avoid missed hairline findings.',
    ],
  },
  {
    id: 'mammography',
    label: 'Breast Mammography',
    anatomicalRegion: 'Preventive Screening · Soft Tissue',
    referenceDataset: 'CBIS-DDSM Public Benchmark',
    recommendedArchitecture: 'ResNet-50 (512×512)',
    targetTensorShape: [512, 512, 3],
    modelActive: false,
    statusLabel: 'Awaiting Evaluated Model',
    qualityChecklist: [
      'Full tissue coverage with uniform compression contrast',
      'High dynamic range capable of resolving micro-details',
      'Low background noise and proper laterality labeling',
    ],
    educationalGuide: [
      'Radiologists assess breast density, architectural symmetry, tissue margins, and calcification distributions using standardized BI-RADS reporting.',
      'Consumer web previews are strictly educational and never replace calibrated diagnostic monitors.',
    ],
  },
];

export interface ImageValidationResult {
  valid: boolean;
  errors: string[];
  targetTensorShape: [number, number, number];
  recommendedNormalization: string;
}

export interface PixelQualityMetrics {
  meanBrightness: number; // 0-255
  contrastStdDev: number; // 0-128
  sharpnessScore: number; // 0-100 edge variance estimate
  dynamicRange: number; // 0-255
  aspectRatio: number;
  exposureRating: 'Balanced' | 'Dark / Underexposed' | 'Bright / Overexposed';
  contrastRating: 'High' | 'Adequate' | 'Low';
  focusRating: 'Sharp' | 'Moderate' | 'Soft / Blurry';
  histogram: { bin: string; count: number }[];
  findings: string[];
}

export const ALLOWED_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateMedicalImageMeta(params: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  widthPx: number;
  heightPx: number;
  modality: ImagingModality;
}): ImageValidationResult {
  const errors: string[] = [];
  const normalizedMime = params.mimeType.toLowerCase();

  if (!ALLOWED_IMAGE_MIME_TYPES.includes(normalizedMime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    errors.push('Supported image formats are PNG, JPEG, and WebP.');
  }

  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0) {
    errors.push('Uploaded image file is empty.');
  } else if (params.sizeBytes > MAX_IMAGE_BYTES) {
    errors.push('Image file exceeds the 10 MB upload limit.');
  }

  if (!Number.isFinite(params.widthPx) || !Number.isFinite(params.heightPx) || params.widthPx < 128 || params.heightPx < 128) {
    errors.push('Minimum image resolution is 128 × 128 pixels.');
  }

  if (params.widthPx > 12000 || params.heightPx > 12000) {
    errors.push('Maximum image dimension is 12,000 pixels.');
  }

  if (!params.fileName || params.fileName.trim().length === 0) {
    errors.push('File name is required.');
  }

  const catalog = IMAGING_CATALOGUE.find((m) => m.id === params.modality) ?? IMAGING_CATALOGUE[0];
  const targetTensorShape = catalog.targetTensorShape;
  const recommendedNormalization = `Resize ${targetTensorShape[0]}×${targetTensorShape[1]}, standardize intensity [0,1], apply channel normalization`;

  return {
    valid: errors.length === 0,
    errors,
    targetTensorShape,
    recommendedNormalization,
  };
}

export function sanitizeFileName(raw: string): string {
  const base = raw.split(/[/\\]/).pop() ?? 'medical_sample.png';
  return base.replace(/[^a-zA-Z0-9._\-]/g, '_').slice(0, 120);
}

/**
 * Pure numerical pixel quality analyzer run over RGBA ImageData arrays.
 * Evaluates exposure, contrast, dynamic range, and edge-gradient sharpness honestly without claiming disease diagnosis.
 */
export function computePixelQualityMetrics(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): PixelQualityMetrics {
  const totalPixels = Math.max(1, width * height);
  const gray = new Float32Array(totalPixels);
  const bins = new Array<number>(8).fill(0);

  let sum = 0;
  let minVal = 255;
  let maxVal = 0;

  for (let i = 0; i < totalPixels; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = lum;
    sum += lum;
    if (lum < minVal) minVal = lum;
    if (lum > maxVal) maxVal = lum;
    const binIdx = Math.min(7, Math.floor(lum / 32));
    bins[binIdx] += 1;
  }

  const meanBrightness = sum / totalPixels;
  let variance = 0;
  for (let i = 0; i < totalPixels; i++) {
    const diff = gray[i] - meanBrightness;
    variance += diff * diff;
  }
  const contrastStdDev = Math.sqrt(variance / totalPixels);

  // Simple gradient magnitude proxy for sharpness
  let edgeSum = 0;
  let edgeCount = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const gx = gray[idx + 1] - gray[idx - 1];
      const gy = gray[idx + width] - gray[idx - width];
      edgeSum += Math.hypot(gx, gy);
      edgeCount += 1;
    }
  }
  const meanEdge = edgeCount > 0 ? edgeSum / edgeCount : 0;
  const sharpnessScore = Math.max(0, Math.min(100, Math.round((meanEdge / 38) * 100)));

  const exposureRating: PixelQualityMetrics['exposureRating'] =
    meanBrightness < 68 ? 'Dark / Underexposed' : meanBrightness > 192 ? 'Bright / Overexposed' : 'Balanced';
  const contrastRating: PixelQualityMetrics['contrastRating'] =
    contrastStdDev >= 52 ? 'High' : contrastStdDev >= 28 ? 'Adequate' : 'Low';
  const focusRating: PixelQualityMetrics['focusRating'] =
    sharpnessScore >= 55 ? 'Sharp' : sharpnessScore >= 28 ? 'Moderate' : 'Soft / Blurry';

  const findings: string[] = [];
  if (exposureRating === 'Balanced') findings.push('Mean luminance sits in a balanced visual range suitable for inspection.');
  else findings.push(`Image appears ${exposureRating.toLowerCase()}; adjusting ambient window/level may improve clarity.`);

  if (contrastRating === 'Low') findings.push('Low tonal contrast detected; subtle structural boundaries may be harder to distinguish.');
  else findings.push(`${contrastRating} tonal contrast (${contrastStdDev.toFixed(1)} SD) supports clear anatomical edge separation.`);

  if (focusRating === 'Soft / Blurry') findings.push('Low edge-gradient energy suggests motion blur or soft focus; consider retaking a sharper frame.');
  else findings.push(`Focus assessment rates as ${focusRating.toLowerCase()} (clarity index ${sharpnessScore}/100).`);

  const labels = ['0–31', '32–63', '64–95', '96–127', '128–159', '160–191', '192–223', '224–255'];
  const histogram = bins.map((count, i) => ({
    bin: labels[i],
    count: Math.round((count / totalPixels) * 1000) / 10,
  }));

  return {
    meanBrightness: Math.round(meanBrightness * 10) / 10,
    contrastStdDev: Math.round(contrastStdDev * 10) / 10,
    sharpnessScore,
    dynamicRange: Math.round(maxVal - minVal),
    aspectRatio: Math.round((width / Math.max(1, height)) * 100) / 100,
    exposureRating,
    contrastRating,
    focusRating,
    histogram,
    findings,
  };
}
