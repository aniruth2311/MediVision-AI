import crypto from 'node:crypto';
import type {
  CalibrationBin,
  DatasetCatalogEntry,
  DatasetTabularSchema,
  MlAlgorithm,
  SplitEvaluationMetrics,
  TrainingHyperparameters,
} from '../src/data/mlTypes.js';

export interface ParsedTabularDataset {
  rows: Record<string, string>[];
  featureNames: string[];
  targetColumn: string;
  classLabels: string[];
  isBinary: boolean;
  positiveValues: string[];
  numericFeatures: string[];
  categoricalFeatures: string[];
  patientGroupIds: (string | null)[];
  patientGroupCount: number | null;
  missingValueCount: number;
  classDistribution: Record<string, number>;
  warnings: string[];
}

interface DecisionTreeNode {
  leaf: boolean;
  featureIndex?: number;
  threshold?: number;
  left?: DecisionTreeNode;
  right?: DecisionTreeNode;
  /** For classification trees (RF): class probabilities; for regression trees (GBM): leaf residual */
  probs?: number[];
  value?: number;
}

export interface TrainedArtifactPayload {
  schemaVersion: 1;
  modelId: string;
  datasetId: string;
  datasetKey: string;
  algorithm: MlAlgorithm;
  isBinary: boolean;
  classLabels: string[];
  featureNames: string[];
  numericFeatures: string[];
  categoricalFeatures: string[];
  categoricalValueMap: Record<string, Record<string, number>>;
  trainImputeMedians: Record<string, number>;
  trainImputeModes: Record<string, string>;
  scalerMeans: number[];
  scalerStds: number[];
  modelState:
    | {
        kind: 'logistic_regression';
        binaryWeights?: number[];
        binaryBias?: number;
        ovrWeights?: number[][];
        ovrBiases?: number[];
      }
    | {
        kind: 'random_forest';
        trees: DecisionTreeNode[];
      }
    | {
        kind: 'gradient_boosting';
        learningRate: number;
        baseOdds?: number[];
        treesPerClass: DecisionTreeNode[][];
      };
}

export interface TrainPipelineResult {
  artifact: TrainedArtifactPayload;
  splitSummary: {
    strategy: string;
    totalRows: number;
    trainRows: number;
    valRows: number;
    testRows: number;
    patientGroupCount: number | null;
  };
  metrics: {
    train: SplitEvaluationMetrics;
    validation: SplitEvaluationMetrics;
    test: SplitEvaluationMetrics;
  };
  logs: string[];
}

const MISSING_TOKENS = new Set(['', '?', 'na', 'n/a', 'nan', 'null', 'none', 'undefined']);

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function splitCsvLine(line: string, delimiter: ',' | 'whitespace'): string[] {
  if (delimiter === 'whitespace') {
    return line.trim().split(/\s+/);
  }
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur.trim());
  return fields;
}

export function isMissingValue(raw: string | undefined): boolean {
  if (raw === undefined || raw === null) return true;
  return MISSING_TOKENS.has(raw.trim().toLowerCase());
}

export function parseAndValidateTabularDataset(
  rawText: string,
  schema: DatasetTabularSchema,
): ParsedTabularDataset {
  const lines = rawText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length < 20) {
    throw new Error(`Dataset contains too few rows (${lines.length}) for train/validation/test splitting.`);
  }

  let columns = [...schema.columns];
  let dataStart = 0;
  if (schema.hasHeader) {
    const headerFields = splitCsvLine(lines[0], schema.delimiter);
    if (headerFields.length >= 2) {
      columns = headerFields;
    }
    dataStart = 1;
  }

  if (!columns.includes(schema.targetColumn)) {
    throw new Error(`Expected target column "${schema.targetColumn}" missing from dataset schema.`);
  }

  const warnings: string[] = [];
  const rows: Record<string, string>[] = [];
  const patientGroupIds: (string | null)[] = [];
  const idSet = new Set(schema.idColumns ?? []);
  const categoricalSet = new Set(schema.categoricalColumns ?? []);
  const zeroAsMissingSet = new Set(schema.zeroAsMissingColumns ?? []);
  const groupRegex = schema.patientGroupRegex ? new RegExp(schema.patientGroupRegex) : null;

  let skippedBadRows = 0;
  let skippedMissingTarget = 0;
  let missingValueCount = 0;

  for (let i = dataStart; i < lines.length; i += 1) {
    const parts = splitCsvLine(lines[i], schema.delimiter);
    if (parts.length !== columns.length) {
      skippedBadRows += 1;
      continue;
    }
    const row: Record<string, string> = {};
    for (let c = 0; c < columns.length; c += 1) {
      const col = columns[c];
      let val = parts[c].trim();
      if (zeroAsMissingSet.has(col) && (val === '0' || val === '0.0')) {
        val = '';
      }
      row[col] = val;
    }
    if (isMissingValue(row[schema.targetColumn])) {
      skippedMissingTarget += 1;
      continue;
    }
    let groupId: string | null = null;
    if (groupRegex && schema.idColumns && schema.idColumns.length > 0) {
      const idVal = row[schema.idColumns[0]] ?? '';
      const m = groupRegex.exec(idVal);
      groupId = m ? (m[1] ?? m[0]) : idVal || null;
    } else if (schema.idColumns && schema.idColumns.length === 1 && groupRegex) {
      const m = groupRegex.exec(row[schema.idColumns[0]] ?? '');
      groupId = m ? (m[1] ?? m[0]) : null;
    }
    patientGroupIds.push(groupId);
    rows.push(row);
  }

  if (skippedBadRows > 0) {
    warnings.push(`Skipped ${skippedBadRows} malformed row(s) with mismatched column count.`);
  }
  if (skippedMissingTarget > 0) {
    warnings.push(`Excluded ${skippedMissingTarget} row(s) with missing target label.`);
  }
  if (rows.length < 20) {
    throw new Error(`Only ${rows.length} valid rows remain after target validation; minimum 20 required.`);
  }

  const featureNames = columns.filter((c) => c !== schema.targetColumn && !idSet.has(c));
  const numericFeatures: string[] = [];
  const categoricalFeatures: string[] = [];

  for (const feat of featureNames) {
    if (categoricalSet.has(feat)) {
      categoricalFeatures.push(feat);
    } else {
      let nonMissing = 0;
      let numericCount = 0;
      for (const row of rows) {
        const v = row[feat];
        if (isMissingValue(v)) {
          missingValueCount += 1;
          continue;
        }
        nonMissing += 1;
        if (Number.isFinite(Number(v))) numericCount += 1;
      }
      if (nonMissing > 0 && numericCount / nonMissing >= 0.85) {
        numericFeatures.push(feat);
      } else {
        categoricalFeatures.push(feat);
      }
    }
  }

  if (categoricalSet.size > 0) {
    for (const feat of categoricalFeatures) {
      for (const row of rows) {
        if (isMissingValue(row[feat])) missingValueCount += 1;
      }
    }
  }

  if (zeroAsMissingSet.size > 0) {
    warnings.push(`Converted physiological zero entries in [${[...zeroAsMissingSet].join(', ')}] to missing before train-only imputation.`);
  }
  if (missingValueCount > 0) {
    warnings.push(`Detected ${missingValueCount} missing feature value(s); imputed using training-split statistics only.`);
  }

  const positiveValues = schema.positiveValues ?? [];
  const isBinary = positiveValues.length > 0;
  const classDistribution: Record<string, number> = {};
  let classLabels: string[];

  if (isBinary) {
    classLabels = schema.classLabels && schema.classLabels.length === 2 ? [...schema.classLabels] : ['Negative', 'Positive'];
    const posSet = new Set(positiveValues.map((v) => v.toLowerCase()));
    classDistribution[classLabels[0]] = 0;
    classDistribution[classLabels[1]] = 0;
    for (const row of rows) {
      const targetRaw = row[schema.targetColumn].trim().toLowerCase();
      const label = posSet.has(targetRaw) ? classLabels[1] : classLabels[0];
      classDistribution[label] = (classDistribution[label] ?? 0) + 1;
    }
  } else {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const val = row[schema.targetColumn].trim();
      counts.set(val, (counts.get(val) ?? 0) + 1);
    }
    classLabels = schema.classLabels && schema.classLabels.length >= 2
      ? schema.classLabels.filter((lbl) => (counts.get(lbl) ?? 0) > 0)
      : [...counts.keys()].sort();
    for (const lbl of classLabels) {
      classDistribution[lbl] = counts.get(lbl) ?? 0;
    }
  }

  if (classLabels.length < 2) {
    throw new Error('Dataset contains fewer than 2 distinct target classes.');
  }

  const distinctGroups = new Set(patientGroupIds.filter((g): g is string => Boolean(g)));
  const patientGroupCount = distinctGroups.size >= 6 ? distinctGroups.size : null;
  if (patientGroupCount !== null) {
    warnings.push(`Identified ${patientGroupCount} distinct subject/patient groups; grouped splitting active to prevent intra-subject leakage.`);
  }

  return {
    rows,
    featureNames,
    targetColumn: schema.targetColumn,
    classLabels,
    isBinary,
    positiveValues,
    numericFeatures,
    categoricalFeatures,
    patientGroupIds,
    patientGroupCount,
    missingValueCount,
    classDistribution,
    warnings,
  };
}

function encodeTargets(parsed: ParsedTabularDataset): number[] {
  if (parsed.isBinary) {
    const posSet = new Set(parsed.positiveValues.map((v) => v.toLowerCase()));
    return parsed.rows.map((r) => (posSet.has(r[parsed.targetColumn].trim().toLowerCase()) ? 1 : 0));
  }
  const labelToIdx = new Map(parsed.classLabels.map((lbl, idx) => [lbl, idx]));
  return parsed.rows.map((r) => labelToIdx.get(r[parsed.targetColumn].trim()) ?? 0);
}

function shuffleInPlace<T>(arr: T[], rand: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function splitIndicesLeakFree(
  y: number[],
  patientGroupIds: (string | null)[],
  valFraction: number,
  testFraction: number,
  seed: number,
): {
  trainIdx: number[];
  valIdx: number[];
  testIdx: number[];
  strategy: string;
  patientGroupCount: number | null;
} {
  const rand = createRng(seed);
  const validGroups = patientGroupIds.every((g) => Boolean(g));
  const distinctGroups = new Set(patientGroupIds.filter((g): g is string => Boolean(g)));

  if (validGroups && distinctGroups.size >= 6) {
    // Group rows by patient/subject ID, then stratify groups by majority label
    const groupToIndices = new Map<string, number[]>();
    for (let i = 0; i < y.length; i += 1) {
      const g = patientGroupIds[i]!;
      const list = groupToIndices.get(g) ?? [];
      list.push(i);
      groupToIndices.set(g, list);
    }

    const byClass = new Map<number, string[]>();
    for (const [g, idxs] of groupToIndices.entries()) {
      const counts = new Map<number, number>();
      for (const idx of idxs) counts.set(y[idx], (counts.get(y[idx]) ?? 0) + 1);
      let maj = y[idxs[0]];
      let best = -1;
      for (const [cls, cnt] of counts.entries()) {
        if (cnt > best) {
          best = cnt;
          maj = cls;
        }
      }
      const gList = byClass.get(maj) ?? [];
      gList.push(g);
      byClass.set(maj, gList);
    }

    const trainIdx: number[] = [];
    const valIdx: number[] = [];
    const testIdx: number[] = [];

    for (const groups of byClass.values()) {
      shuffleInPlace(groups, rand);
      const nG = groups.length;
      const nTestG = Math.max(1, Math.round(nG * testFraction));
      const nValG = Math.max(1, Math.round(nG * valFraction));
      const safeTestG = Math.min(nTestG, Math.max(1, nG - 2));
      const safeValG = Math.min(nValG, Math.max(1, nG - safeTestG - 1));

      for (let gi = 0; gi < groups.length; gi += 1) {
        const rows = groupToIndices.get(groups[gi])!;
        if (gi < safeTestG) testIdx.push(...rows);
        else if (gi < safeTestG + safeValG) valIdx.push(...rows);
        else trainIdx.push(...rows);
      }
    }

    return {
      trainIdx: shuffleInPlace(trainIdx, rand),
      valIdx: shuffleInPlace(valIdx, rand),
      testIdx: shuffleInPlace(testIdx, rand),
      strategy: `Patient-ID grouped stratified split (${distinctGroups.size} subjects; zero subject overlap)`,
      patientGroupCount: distinctGroups.size,
    };
  }

  // Row-level stratified split across Train / Val / Test
  const byClass = new Map<number, number[]>();
  for (let i = 0; i < y.length; i += 1) {
    const list = byClass.get(y[i]) ?? [];
    list.push(i);
    byClass.set(y[i], list);
  }

  const trainIdx: number[] = [];
  const valIdx: number[] = [];
  const testIdx: number[] = [];

  for (const idxs of byClass.values()) {
    shuffleInPlace(idxs, rand);
    const n = idxs.length;
    const nTest = Math.max(1, Math.round(n * testFraction));
    const nVal = Math.max(1, Math.round(n * valFraction));
    const safeTest = Math.min(nTest, Math.max(0, n - 2));
    const safeVal = Math.min(nVal, Math.max(0, n - safeTest - 1));

    for (let j = 0; j < n; j += 1) {
      if (j < safeTest) testIdx.push(idxs[j]);
      else if (j < safeTest + safeVal) valIdx.push(idxs[j]);
      else trainIdx.push(idxs[j]);
    }
  }

  return {
    trainIdx: shuffleInPlace(trainIdx, rand),
    valIdx: shuffleInPlace(valIdx, rand),
    testIdx: shuffleInPlace(testIdx, rand),
    strategy: 'Deterministic stratified Train / Validation / Independent Test split',
    patientGroupCount: null,
  };
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function fitTrainPreprocessor(
  parsed: ParsedTabularDataset,
  trainIdx: number[],
): {
  categoricalValueMap: Record<string, Record<string, number>>;
  trainImputeMedians: Record<string, number>;
  trainImputeModes: Record<string, string>;
  scalerMeans: number[];
  scalerStds: number[];
} {
  const trainImputeMedians: Record<string, number> = {};
  const trainImputeModes: Record<string, string> = {};
  const categoricalValueMap: Record<string, Record<string, number>> = {};

  for (const feat of parsed.numericFeatures) {
    const vals: number[] = [];
    for (const i of trainIdx) {
      const raw = parsed.rows[i][feat];
      if (!isMissingValue(raw)) {
        const n = Number(raw);
        if (Number.isFinite(n)) vals.push(n);
      }
    }
    trainImputeMedians[feat] = median(vals);
  }

  for (const feat of parsed.categoricalFeatures) {
    const counts = new Map<string, number>();
    for (const i of trainIdx) {
      const raw = parsed.rows[i][feat];
      if (!isMissingValue(raw)) {
        const norm = raw.trim();
        counts.set(norm, (counts.get(norm) ?? 0) + 1);
      }
    }
    let bestMode = 'unknown';
    let bestCount = -1;
    for (const [k, v] of counts.entries()) {
      if (v > bestCount) {
        bestCount = v;
        bestMode = k;
      }
    }
    trainImputeModes[feat] = bestMode;
    const sortedCats = [...counts.keys()].sort();
    const map: Record<string, number> = {};
    sortedCats.forEach((c, idx) => {
      map[c] = idx;
    });
    categoricalValueMap[feat] = map;
  }

  const rawTrainMatrix = trainIdx.map((i) =>
    transformRowToRawNumeric(
      parsed.rows[i],
      parsed.featureNames,
      parsed.numericFeatures,
      parsed.categoricalFeatures,
      categoricalValueMap,
      trainImputeMedians,
      trainImputeModes,
    ),
  );

  const p = parsed.featureNames.length;
  const scalerMeans = new Array<number>(p).fill(0);
  const scalerStds = new Array<number>(p).fill(1);
  const n = Math.max(1, rawTrainMatrix.length);

  for (let j = 0; j < p; j += 1) {
    let sum = 0;
    for (let r = 0; r < rawTrainMatrix.length; r += 1) sum += rawTrainMatrix[r][j];
    scalerMeans[j] = sum / n;
  }
  for (let j = 0; j < p; j += 1) {
    let sq = 0;
    for (let r = 0; r < rawTrainMatrix.length; r += 1) {
      const d = rawTrainMatrix[r][j] - scalerMeans[j];
      sq += d * d;
    }
    const sd = Math.sqrt(sq / n);
    scalerStds[j] = sd > 1e-8 ? sd : 1;
  }

  return {
    categoricalValueMap,
    trainImputeMedians,
    trainImputeModes,
    scalerMeans,
    scalerStds,
  };
}

function transformRowToRawNumeric(
  row: Record<string, string | number | boolean | undefined>,
  featureNames: string[],
  numericFeatures: string[],
  categoricalFeatures: string[],
  categoricalValueMap: Record<string, Record<string, number>>,
  trainImputeMedians: Record<string, number>,
  trainImputeModes: Record<string, string>,
): number[] {
  const numSet = new Set(numericFeatures);
  return featureNames.map((feat) => {
    const rawVal = row[feat];
    const strVal = rawVal === undefined || rawVal === null ? '' : String(rawVal).trim();
    if (numSet.has(feat)) {
      if (isMissingValue(strVal)) return trainImputeMedians[feat] ?? 0;
      const n = Number(strVal);
      return Number.isFinite(n) ? n : (trainImputeMedians[feat] ?? 0);
    }
    if (categoricalFeatures.includes(feat)) {
      const map = categoricalValueMap[feat] ?? {};
      const resolved = isMissingValue(strVal) ? (trainImputeModes[feat] ?? '') : strVal;
      if (resolved in map) return map[resolved];
      const lowerKey = Object.keys(map).find((k) => k.toLowerCase() === resolved.toLowerCase());
      if (lowerKey) return map[lowerKey];
      const modeVal = trainImputeModes[feat];
      return modeVal && modeVal in map ? map[modeVal] : 0;
    }
    return 0;
  });
}

function standardizeRow(raw: number[], means: number[], stds: number[]): number[] {
  return raw.map((v, j) => (v - means[j]) / stds[j]);
}

function sigmoid(z: number): number {
  if (z > 30) return 1 - 1e-13;
  if (z < -30) return 1e-13;
  return 1 / (1 + Math.exp(-z));
}

function computeBinaryLogLoss(y: number[], probs: number[]): number {
  let loss = 0;
  for (let i = 0; i < y.length; i += 1) {
    const p = Math.min(1 - 1e-7, Math.max(1e-7, probs[i]));
    loss -= y[i] * Math.log(p) + (1 - y[i]) * Math.log(1 - p);
  }
  return loss / Math.max(1, y.length);
}

function fitBinaryLogisticRegression(
  XTrain: number[][],
  yTrain: number[],
  XVal: number[][],
  yVal: number[],
  hp: TrainingHyperparameters,
): { weights: number[]; bias: number } {
  const n = XTrain.length;
  const p = XTrain[0]?.length ?? 0;
  const weights = new Array<number>(p).fill(0);
  const posCount = yTrain.filter((v) => v === 1).length;
  const negCount = Math.max(1, n - posCount);
  const posWeight = hp.classWeighting === 'balanced' && posCount > 0 ? n / (2 * posCount) : 1;
  const negWeight = hp.classWeighting === 'balanced' ? n / (2 * negCount) : 1;

  let bias = posCount > 0 && negCount > 0 ? Math.log(posCount / negCount) : 0;
  const epochs = hp.epochs ?? 280;
  const baseLr = hp.learningRate ?? 0.12;
  const l2 = hp.l2Penalty ?? 0.01;

  let bestWeights = [...weights];
  let bestBias = bias;
  let bestValLoss = Number.POSITIVE_INFINITY;

  for (let epoch = 0; epoch < epochs; epoch += 1) {
    const lr = baseLr / (1 + 0.008 * epoch);
    const gradW = new Array<number>(p).fill(0);
    let gradB = 0;
    let totalW = 0;

    for (let i = 0; i < n; i += 1) {
      let z = bias;
      const row = XTrain[i];
      for (let j = 0; j < p; j += 1) z += row[j] * weights[j];
      const pred = sigmoid(z);
      const sw = yTrain[i] === 1 ? posWeight : negWeight;
      const err = (pred - yTrain[i]) * sw;
      gradB += err;
      totalW += sw;
      for (let j = 0; j < p; j += 1) gradW[j] += err * row[j];
    }

    const norm = Math.max(1, totalW);
    bias -= lr * (gradB / norm);
    for (let j = 0; j < p; j += 1) {
      weights[j] -= lr * (gradW[j] / norm + l2 * weights[j]);
    }

    if (XVal.length > 0 && (epoch % 10 === 0 || epoch === epochs - 1)) {
      const valProbs = XVal.map((row) => {
        let z = bias;
        for (let j = 0; j < p; j += 1) z += row[j] * weights[j];
        return sigmoid(z);
      });
      const valLoss = computeBinaryLogLoss(yVal, valProbs);
      if (valLoss < bestValLoss) {
        bestValLoss = valLoss;
        bestWeights = [...weights];
        bestBias = bias;
      }
    }
  }

  return XVal.length > 0 ? { weights: bestWeights, bias: bestBias } : { weights, bias };
}

function predictBinaryLogReg(X: number[][], weights: number[], bias: number): number[] {
  return X.map((row) => {
    let z = bias;
    for (let j = 0; j < weights.length; j += 1) z += row[j] * weights[j];
    return sigmoid(z);
  });
}

function giniFromCounts(counts: number[], totalWeight: number): number {
  if (totalWeight <= 0) return 0;
  let sumSq = 0;
  for (const c of counts) {
    const p = c / totalWeight;
    sumSq += p * p;
  }
  return 1 - sumSq;
}

function buildClassificationTree(
  X: number[][],
  y: number[],
  sampleWeights: number[],
  indices: number[],
  numClasses: number,
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
  maxFeatures: number,
  rand: () => number,
): DecisionTreeNode {
  const counts = new Array<number>(numClasses).fill(0);
  let totalW = 0;
  for (const idx of indices) {
    counts[y[idx]] += sampleWeights[idx];
    totalW += sampleWeights[idx];
  }
  const probs = counts.map((c) => (totalW > 0 ? c / totalW : 1 / numClasses));
  const nonZeroClasses = counts.filter((c) => c > 0).length;

  if (depth >= maxDepth || indices.length < minSamplesLeaf * 2 || nonZeroClasses <= 1) {
    return { leaf: true, probs };
  }

  const p = X[0].length;
  const featIndices = Array.from({ length: p }, (_, i) => i);
  shuffleInPlace(featIndices, rand);
  const chosenFeats = featIndices.slice(0, Math.min(maxFeatures, p));

  const parentGini = giniFromCounts(counts, totalW);
  let bestGain = 1e-7;
  let bestFeat = -1;
  let bestThresh = 0;
  let bestLeft: number[] = [];
  let bestRight: number[] = [];

  for (const feat of chosenFeats) {
    const pairs = indices.map((idx) => ({ v: X[idx][feat], idx })).sort((a, b) => a.v - b.v);
    const leftCounts = new Array<number>(numClasses).fill(0);
    const rightCounts = [...counts];
    let leftW = 0;
    let rightW = totalW;

    for (let i = 0; i < pairs.length - 1; i += 1) {
      const idx = pairs[i].idx;
      const w = sampleWeights[idx];
      leftCounts[y[idx]] += w;
      rightCounts[y[idx]] -= w;
      leftW += w;
      rightW -= w;

      if (i + 1 < minSamplesLeaf || pairs.length - (i + 1) < minSamplesLeaf) continue;
      if (pairs[i].v === pairs[i + 1].v) continue;

      const giniL = giniFromCounts(leftCounts, leftW);
      const giniR = giniFromCounts(rightCounts, rightW);
      const weightedGini = (leftW / totalW) * giniL + (rightW / totalW) * giniR;
      const gain = parentGini - weightedGini;
      if (gain > bestGain) {
        bestGain = gain;
        bestFeat = feat;
        bestThresh = (pairs[i].v + pairs[i + 1].v) / 2;
      }
    }
  }

  if (bestFeat === -1) {
    return { leaf: true, probs };
  }

  bestLeft = [];
  bestRight = [];
  for (const idx of indices) {
    if (X[idx][bestFeat] <= bestThresh) bestLeft.push(idx);
    else bestRight.push(idx);
  }

  if (bestLeft.length < minSamplesLeaf || bestRight.length < minSamplesLeaf) {
    return { leaf: true, probs };
  }

  return {
    leaf: false,
    featureIndex: bestFeat,
    threshold: bestThresh,
    left: buildClassificationTree(X, y, sampleWeights, bestLeft, numClasses, depth + 1, maxDepth, minSamplesLeaf, maxFeatures, rand),
    right: buildClassificationTree(X, y, sampleWeights, bestRight, numClasses, depth + 1, maxDepth, minSamplesLeaf, maxFeatures, rand),
  };
}

function evalClassificationTree(node: DecisionTreeNode, row: number[]): number[] {
  let cur = node;
  while (!cur.leaf) {
    if (row[cur.featureIndex!] <= cur.threshold!) cur = cur.left!;
    else cur = cur.right!;
  }
  return cur.probs!;
}

function fitRandomForest(
  XTrain: number[][],
  yTrain: number[],
  numClasses: number,
  hp: TrainingHyperparameters,
): DecisionTreeNode[] {
  const n = XTrain.length;
  const p = XTrain[0]?.length ?? 1;
  const nEstimators = hp.nEstimators ?? 28;
  const maxDepth = hp.maxDepth ?? 6;
  const minSamplesLeaf = hp.minSamplesLeaf ?? 3;
  const maxFeatures = Math.max(1, Math.floor(Math.sqrt(p)));
  const rand = createRng(hp.seed + 101);

  const classCounts = new Array<number>(numClasses).fill(0);
  for (const c of yTrain) classCounts[c] += 1;
  const sampleWeights = yTrain.map((c) =>
    hp.classWeighting === 'balanced' && classCounts[c] > 0 ? n / (numClasses * classCounts[c]) : 1,
  );

  const trees: DecisionTreeNode[] = [];
  for (let t = 0; t < nEstimators; t += 1) {
    const bootIndices: number[] = [];
    for (let i = 0; i < n; i += 1) {
      bootIndices.push(Math.floor(rand() * n));
    }
    trees.push(
      buildClassificationTree(
        XTrain,
        yTrain,
        sampleWeights,
        bootIndices,
        numClasses,
        0,
        maxDepth,
        minSamplesLeaf,
        maxFeatures,
        rand,
      ),
    );
  }
  return trees;
}

function buildRegressionTree(
  X: number[][],
  residuals: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
): DecisionTreeNode {
  let meanVal = 0;
  for (const idx of indices) meanVal += residuals[idx];
  meanVal /= Math.max(1, indices.length);

  if (depth >= maxDepth || indices.length < minSamplesLeaf * 2) {
    return { leaf: true, value: meanVal };
  }

  const p = X[0].length;
  let totalSq = 0;
  for (const idx of indices) {
    const d = residuals[idx] - meanVal;
    totalSq += d * d;
  }

  let bestGain = 1e-6;
  let bestFeat = -1;
  let bestThresh = 0;

  for (let feat = 0; feat < p; feat += 1) {
    const pairs = indices.map((idx) => ({ v: X[idx][feat], idx })).sort((a, b) => a.v - b.v);
    let leftSum = 0;
    let rightSum = meanVal * pairs.length;
    let leftSq = 0;
    let rightSq = 0;
    // Fast variance reduction: gain = (leftSum^2 / nL) + (rightSum^2 / nR) - (totalSum^2 / n)
    const totalSum = rightSum;
    const n = pairs.length;
    const baseScore = (totalSum * totalSum) / n;

    for (let i = 0; i < n - 1; i += 1) {
      const r = residuals[pairs[i].idx];
      leftSum += r;
      rightSum -= r;
      const nL = i + 1;
      const nR = n - nL;
      if (nL < minSamplesLeaf || nR < minSamplesLeaf) continue;
      if (pairs[i].v === pairs[i + 1].v) continue;

      leftSq = (leftSum * leftSum) / nL;
      rightSq = (rightSum * rightSum) / nR;
      const gain = leftSq + rightSq - baseScore;
      if (gain > bestGain && totalSq > 0) {
        bestGain = gain;
        bestFeat = feat;
        bestThresh = (pairs[i].v + pairs[i + 1].v) / 2;
      }
    }
  }

  if (bestFeat === -1) {
    return { leaf: true, value: meanVal };
  }

  const leftIdx: number[] = [];
  const rightIdx: number[] = [];
  for (const idx of indices) {
    if (X[idx][bestFeat] <= bestThresh) leftIdx.push(idx);
    else rightIdx.push(idx);
  }
  if (leftIdx.length < minSamplesLeaf || rightIdx.length < minSamplesLeaf) {
    return { leaf: true, value: meanVal };
  }

  return {
    leaf: false,
    featureIndex: bestFeat,
    threshold: bestThresh,
    left: buildRegressionTree(X, residuals, leftIdx, depth + 1, maxDepth, minSamplesLeaf),
    right: buildRegressionTree(X, residuals, rightIdx, depth + 1, maxDepth, minSamplesLeaf),
  };
}

function evalRegressionTree(node: DecisionTreeNode, row: number[]): number {
  let cur = node;
  while (!cur.leaf) {
    if (row[cur.featureIndex!] <= cur.threshold!) cur = cur.left!;
    else cur = cur.right!;
  }
  return cur.value ?? 0;
}

function fitBinaryGradientBoosting(
  XTrain: number[][],
  yBinary: number[],
  XVal: number[][],
  yValBinary: number[],
  hp: TrainingHyperparameters,
): { baseOdds: number; trees: DecisionTreeNode[]; learningRate: number } {
  const n = XTrain.length;
  const pos = yBinary.filter((v) => v === 1).length;
  const p0 = Math.min(0.95, Math.max(0.05, pos / Math.max(1, n)));
  const baseOdds = Math.log(p0 / (1 - p0));
  const lr = hp.learningRate ?? 0.08;
  const nEst = hp.nEstimators ?? 45;
  const maxDepth = Math.min(3, hp.maxDepth ?? 3);
  const minLeaf = hp.minSamplesLeaf ?? 4;
  const rand = createRng(hp.seed + 303);

  const posW = hp.classWeighting === 'balanced' && pos > 0 ? n / (2 * pos) : 1;
  const negW = hp.classWeighting === 'balanced' && n - pos > 0 ? n / (2 * (n - pos)) : 1;

  const trainRaw = new Array<number>(n).fill(baseOdds);
  const valRaw = new Array<number>(XVal.length).fill(baseOdds);
  const trees: DecisionTreeNode[] = [];
  let bestValLoss = Number.POSITIVE_INFINITY;
  let bestTreeCount = nEst;

  for (let m = 0; m < nEst; m += 1) {
    const residuals = new Array<number>(n);
    for (let i = 0; i < n; i += 1) {
      const prob = sigmoid(trainRaw[i]);
      const sw = yBinary[i] === 1 ? posW : negW;
      residuals[i] = (yBinary[i] - prob) * sw;
    }

    const subIndices: number[] = [];
    for (let i = 0; i < n; i += 1) {
      if (rand() < 0.85) subIndices.push(i);
    }
    const useIndices = subIndices.length >= minLeaf * 2 ? subIndices : Array.from({ length: n }, (_, i) => i);
    const tree = buildRegressionTree(XTrain, residuals, useIndices, 0, maxDepth, minLeaf);
    trees.push(tree);

    for (let i = 0; i < n; i += 1) trainRaw[i] += lr * evalRegressionTree(tree, XTrain[i]);

    if (XVal.length > 0) {
      const valProbs: number[] = [];
      for (let i = 0; i < XVal.length; i += 1) {
        valRaw[i] += lr * evalRegressionTree(tree, XVal[i]);
        valProbs.push(sigmoid(valRaw[i]));
      }
      const valLoss = computeBinaryLogLoss(yValBinary, valProbs);
      if (valLoss < bestValLoss) {
        bestValLoss = valLoss;
        bestTreeCount = trees.length;
      }
    }
  }

  return {
    baseOdds,
    trees: XVal.length > 0 ? trees.slice(0, Math.max(5, bestTreeCount)) : trees,
    learningRate: lr,
  };
}

function computeBinaryRocAuc(yTrueBinary: number[], scores: number[]): number | null {
  const posScores: number[] = [];
  const negScores: number[] = [];
  for (let i = 0; i < yTrueBinary.length; i += 1) {
    if (yTrueBinary[i] === 1) posScores.push(scores[i]);
    else negScores.push(scores[i]);
  }
  if (posScores.length === 0 || negScores.length === 0) return null;

  let wins = 0;
  for (const p of posScores) {
    for (const n of negScores) {
      if (p > n) wins += 1;
      else if (p === n) wins += 0.5;
    }
  }
  return Number((wins / (posScores.length * negScores.length)).toFixed(4));
}

function computeCalibrationBins(yBinary: number[], probs: number[]): CalibrationBin[] {
  const buckets = [
    { label: '0–20%', min: 0, max: 0.2, count: 0, predSum: 0, obsSum: 0 },
    { label: '20–40%', min: 0.2, max: 0.4, count: 0, predSum: 0, obsSum: 0 },
    { label: '40–60%', min: 0.4, max: 0.6, count: 0, predSum: 0, obsSum: 0 },
    { label: '60–80%', min: 0.6, max: 0.8, count: 0, predSum: 0, obsSum: 0 },
    { label: '80–100%', min: 0.8, max: 1.0001, count: 0, predSum: 0, obsSum: 0 },
  ];
  for (let i = 0; i < yBinary.length; i += 1) {
    const p = Math.min(1, Math.max(0, probs[i]));
    const b = buckets.find((bk) => p >= bk.min && p < bk.max) ?? buckets[4];
    b.count += 1;
    b.predSum += p;
    b.obsSum += yBinary[i];
  }
  return buckets.map((b) => ({
    binLabel: b.label,
    count: b.count,
    meanPredicted: b.count > 0 ? Number((b.predSum / b.count).toFixed(4)) : 0,
    observedRate: b.count > 0 ? Number((b.obsSum / b.count).toFixed(4)) : 0,
  }));
}

function evaluateSplit(
  splitName: 'train' | 'validation' | 'test',
  yTrue: number[],
  probMatrix: number[][],
  classLabels: string[],
  isBinary: boolean,
): SplitEvaluationMetrics {
  const k = classLabels.length;
  const n = yTrue.length;
  const matrix = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const classCounts: Record<string, number> = {};
  for (const lbl of classLabels) classCounts[lbl] = 0;

  let correct = 0;
  let logLossSum = 0;

  for (let i = 0; i < n; i += 1) {
    const truth = yTrue[i];
    const probs = probMatrix[i];
    classCounts[classLabels[truth]] = (classCounts[classLabels[truth]] ?? 0) + 1;

    let pred = 0;
    if (isBinary) {
      pred = probs[1] >= 0.5 ? 1 : 0;
    } else {
      let bestP = -1;
      for (let c = 0; c < k; c += 1) {
        if (probs[c] > bestP) {
          bestP = probs[c];
          pred = c;
        }
      }
    }
    if (pred === truth) correct += 1;
    matrix[truth][pred] += 1;
    const pTruth = Math.min(1 - 1e-7, Math.max(1e-7, probs[truth] ?? 1 / k));
    logLossSum -= Math.log(pTruth);
  }

  const accuracy = Number((correct / Math.max(1, n)).toFixed(4));
  const logLoss = Number((logLossSum / Math.max(1, n)).toFixed(4));

  if (isBinary) {
    const tn = matrix[0][0];
    const fp = matrix[0][1];
    const fn = matrix[1][0];
    const tp = matrix[1][1];
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const specificity = tn + fp > 0 ? tn / (tn + fp) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    const posProbs = probMatrix.map((row) => row[1]);
    const rocAuc = computeBinaryRocAuc(yTrue, posProbs);
    let brierSum = 0;
    for (let i = 0; i < n; i += 1) {
      const d = posProbs[i] - yTrue[i];
      brierSum += d * d;
    }

    return {
      splitName,
      sampleCount: n,
      classCounts,
      accuracy,
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1Score: Number(f1.toFixed(4)),
      sensitivity: Number(recall.toFixed(4)),
      specificity: Number(specificity.toFixed(4)),
      rocAuc,
      logLoss,
      brierScore: Number((brierSum / Math.max(1, n)).toFixed(4)),
      confusionMatrix: { labels: classLabels, matrix },
      calibrationBins: computeCalibrationBins(yTrue, posProbs),
    };
  }

  // Multiclass macro precision, recall, F1, specificity, OvR ROC-AUC, multiclass Brier
  let precSum = 0;
  let recSum = 0;
  let f1Sum = 0;
  let specSum = 0;
  const aucs: number[] = [];

  for (let c = 0; c < k; c += 1) {
    let tp = matrix[c][c];
    let fp = 0;
    let fn = 0;
    let tn = 0;
    for (let r = 0; r < k; r += 1) {
      for (let col = 0; col < k; col += 1) {
        if (r === c && col !== c) fn += matrix[r][col];
        else if (r !== c && col === c) fp += matrix[r][col];
        else if (r !== c && col !== c) tn += matrix[r][col];
      }
    }
    const pr = tp + fp > 0 ? tp / (tp + fp) : 0;
    const rc = tp + fn > 0 ? tp / (tp + fn) : 0;
    const sp = tn + fp > 0 ? tn / (tn + fp) : 0;
    const f1 = pr + rc > 0 ? (2 * pr * rc) / (pr + rc) : 0;
    precSum += pr;
    recSum += rc;
    f1Sum += f1;
    specSum += sp;

    const auc = computeBinaryRocAuc(
      yTrue.map((v) => (v === c ? 1 : 0)),
      probMatrix.map((row) => row[c]),
    );
    if (auc !== null) aucs.push(auc);
  }

  let brierMulti = 0;
  for (let i = 0; i < n; i += 1) {
    for (let c = 0; c < k; c += 1) {
      const target = yTrue[i] === c ? 1 : 0;
      const d = probMatrix[i][c] - target;
      brierMulti += d * d;
    }
  }

  return {
    splitName,
    sampleCount: n,
    classCounts,
    accuracy,
    precision: Number((precSum / k).toFixed(4)),
    recall: Number((recSum / k).toFixed(4)),
    f1Score: Number((f1Sum / k).toFixed(4)),
    sensitivity: Number((recSum / k).toFixed(4)),
    specificity: Number((specSum / k).toFixed(4)),
    rocAuc: aucs.length > 0 ? Number((aucs.reduce((a, b) => a + b, 0) / aucs.length).toFixed(4)) : null,
    logLoss,
    brierScore: Number((brierMulti / Math.max(1, n)).toFixed(4)),
    confusionMatrix: { labels: classLabels, matrix },
    calibrationBins: computeCalibrationBins(
      yTrue.map((v) => (v === k - 1 ? 1 : 0)),
      probMatrix.map((row) => row[k - 1]),
    ),
  };
}

function predictProbMatrix(artifact: TrainedArtifactPayload, XScaled: number[][]): number[][] {
  const k = artifact.classLabels.length;
  const state = artifact.modelState;

  if (state.kind === 'logistic_regression') {
    if (artifact.isBinary && state.binaryWeights) {
      const posProbs = predictBinaryLogReg(XScaled, state.binaryWeights, state.binaryBias ?? 0);
      return posProbs.map((p) => [1 - p, p]);
    }
    const ovrW = state.ovrWeights ?? [];
    const ovrB = state.ovrBiases ?? [];
    return XScaled.map((row) => {
      const raw = ovrW.map((w, c) => {
        let z = ovrB[c] ?? 0;
        for (let j = 0; j < w.length; j += 1) z += row[j] * w[j];
        return sigmoid(z);
      });
      const sum = raw.reduce((a, b) => a + b, 0);
      return sum > 0 ? raw.map((p) => p / sum) : new Array<number>(k).fill(1 / k);
    });
  }

  if (state.kind === 'random_forest') {
    const trees = state.trees;
    return XScaled.map((row) => {
      const avg = new Array<number>(k).fill(0);
      for (const tree of trees) {
        const pr = evalClassificationTree(tree, row);
        for (let c = 0; c < k; c += 1) avg[c] += pr[c] ?? 0;
      }
      return avg.map((v) => v / Math.max(1, trees.length));
    });
  }

  // Gradient Boosting
  const lr = state.learningRate;
  const baseOdds = state.baseOdds ?? [];
  const treesPerClass = state.treesPerClass;
  if (artifact.isBinary) {
    const trees = treesPerClass[0] ?? [];
    const b0 = baseOdds[0] ?? 0;
    return XScaled.map((row) => {
      let score = b0;
      for (const t of trees) score += lr * evalRegressionTree(t, row);
      const p = sigmoid(score);
      return [1 - p, p];
    });
  }

  return XScaled.map((row) => {
    const raw = treesPerClass.map((trees, c) => {
      let score = baseOdds[c] ?? 0;
      for (const t of trees) score += lr * evalRegressionTree(t, row);
      return sigmoid(score);
    });
    const sum = raw.reduce((a, b) => a + b, 0);
    return sum > 0 ? raw.map((p) => p / sum) : new Array<number>(k).fill(1 / k);
  });
}

export function trainTabularModelPipeline(params: {
  dataset: DatasetCatalogEntry;
  rawCsvText: string;
  algorithm: Exclude<MlAlgorithm, 'cnn_densenet121' | 'cnn_efficientnet_b0'>;
  hyperparameters: TrainingHyperparameters;
  modelId: string;
}): TrainPipelineResult {
  const { dataset, rawCsvText, algorithm, hyperparameters, modelId } = params;
  if (!dataset.tabularSchema) {
    throw new Error(`Dataset "${dataset.name}" does not define a supervised tabular schema.`);
  }

  const logs: string[] = [];
  logs.push(`[1/6] Loading and schema-validating ${dataset.name} (${dataset.key})...`);
  const parsed = parseAndValidateTabularDataset(rawCsvText, dataset.tabularSchema);
  logs.push(
    `[2/6] Parsed ${parsed.rows.length} valid records, ${parsed.featureNames.length} features (${parsed.numericFeatures.length} numeric, ${parsed.categoricalFeatures.length} categorical), classes: ${JSON.stringify(parsed.classDistribution)}.`,
  );

  const y = encodeTargets(parsed);
  const split = splitIndicesLeakFree(
    y,
    parsed.patientGroupIds,
    hyperparameters.valFraction,
    hyperparameters.testFraction,
    hyperparameters.seed,
  );
  logs.push(
    `[3/6] Split (${split.strategy}): train=${split.trainIdx.length}, val=${split.valIdx.length}, test=${split.testIdx.length}.`,
  );

  const prep = fitTrainPreprocessor(parsed, split.trainIdx);
  const encodeSplit = (indices: number[]) =>
    indices.map((i) =>
      standardizeRow(
        transformRowToRawNumeric(
          parsed.rows[i],
          parsed.featureNames,
          parsed.numericFeatures,
          parsed.categoricalFeatures,
          prep.categoricalValueMap,
          prep.trainImputeMedians,
          prep.trainImputeModes,
        ),
        prep.scalerMeans,
        prep.scalerStds,
      ),
    );

  const XTrain = encodeSplit(split.trainIdx);
  const XVal = encodeSplit(split.valIdx);
  const XTest = encodeSplit(split.testIdx);
  const yTrain = split.trainIdx.map((i) => y[i]);
  const yVal = split.valIdx.map((i) => y[i]);
  const yTest = split.testIdx.map((i) => y[i]);

  logs.push(
    `[4/6] Fitted median/mode imputer & standard scaler exclusively on training split (missing count across full table=${parsed.missingValueCount}).`,
  );

  const numClasses = parsed.classLabels.length;
  let modelState: TrainedArtifactPayload['modelState'];

  if (algorithm === 'logistic_regression') {
    logs.push(`[5/6] Training L2-regularized Logistic Regression (epochs=${hyperparameters.epochs ?? 280}, lr=${hyperparameters.learningRate ?? 0.12}, classWeight=${hyperparameters.classWeighting})...`);
    if (parsed.isBinary) {
      const fitted = fitBinaryLogisticRegression(XTrain, yTrain, XVal, yVal, hyperparameters);
      modelState = { kind: 'logistic_regression', binaryWeights: fitted.weights, binaryBias: fitted.bias };
    } else {
      const ovrWeights: number[][] = [];
      const ovrBiases: number[] = [];
      for (let c = 0; c < numClasses; c += 1) {
        const fitted = fitBinaryLogisticRegression(
          XTrain,
          yTrain.map((v) => (v === c ? 1 : 0)),
          XVal,
          yVal.map((v) => (v === c ? 1 : 0)),
          hyperparameters,
        );
        ovrWeights.push(fitted.weights);
        ovrBiases.push(fitted.bias);
      }
      modelState = { kind: 'logistic_regression', ovrWeights, ovrBiases };
    }
  } else if (algorithm === 'random_forest') {
    logs.push(`[5/6] Training Random Forest ensemble (trees=${hyperparameters.nEstimators ?? 28}, maxDepth=${hyperparameters.maxDepth ?? 6}, classWeight=${hyperparameters.classWeighting})...`);
    const trees = fitRandomForest(XTrain, yTrain, numClasses, hyperparameters);
    modelState = { kind: 'random_forest', trees };
  } else {
    logs.push(`[5/6] Training Gradient Boosted Trees (estimators=${hyperparameters.nEstimators ?? 45}, lr=${hyperparameters.learningRate ?? 0.08}, maxDepth=${Math.min(3, hyperparameters.maxDepth ?? 3)})...`);
    if (parsed.isBinary) {
      const fitted = fitBinaryGradientBoosting(XTrain, yTrain, XVal, yVal, hyperparameters);
      modelState = {
        kind: 'gradient_boosting',
        learningRate: fitted.learningRate,
        baseOdds: [fitted.baseOdds],
        treesPerClass: [fitted.trees],
      };
    } else {
      const baseOdds: number[] = [];
      const treesPerClass: DecisionTreeNode[][] = [];
      let lrUsed = hyperparameters.learningRate ?? 0.08;
      for (let c = 0; c < numClasses; c += 1) {
        const fitted = fitBinaryGradientBoosting(
          XTrain,
          yTrain.map((v) => (v === c ? 1 : 0)),
          XVal,
          yVal.map((v) => (v === c ? 1 : 0)),
          hyperparameters,
        );
        baseOdds.push(fitted.baseOdds);
        treesPerClass.push(fitted.trees);
        lrUsed = fitted.learningRate;
      }
      modelState = { kind: 'gradient_boosting', learningRate: lrUsed, baseOdds, treesPerClass };
    }
  }

  const artifact: TrainedArtifactPayload = {
    schemaVersion: 1,
    modelId,
    datasetId: dataset.id,
    datasetKey: dataset.key,
    algorithm,
    isBinary: parsed.isBinary,
    classLabels: parsed.classLabels,
    featureNames: parsed.featureNames,
    numericFeatures: parsed.numericFeatures,
    categoricalFeatures: parsed.categoricalFeatures,
    categoricalValueMap: prep.categoricalValueMap,
    trainImputeMedians: prep.trainImputeMedians,
    trainImputeModes: prep.trainImputeModes,
    scalerMeans: prep.scalerMeans,
    scalerStds: prep.scalerStds,
    modelState,
  };

  const trainProbs = predictProbMatrix(artifact, XTrain);
  const valProbs = predictProbMatrix(artifact, XVal);
  const testProbs = predictProbMatrix(artifact, XTest);

  const metrics = {
    train: evaluateSplit('train', yTrain, trainProbs, parsed.classLabels, parsed.isBinary),
    validation: evaluateSplit('validation', yVal, valProbs, parsed.classLabels, parsed.isBinary),
    test: evaluateSplit('test', yTest, testProbs, parsed.classLabels, parsed.isBinary),
  };

  logs.push(
    `[6/6] Evaluation complete — Test Accuracy ${(metrics.test.accuracy * 100).toFixed(1)}%, F1 ${(metrics.test.f1Score * 100).toFixed(1)}%, ROC-AUC ${metrics.test.rocAuc ?? 'n/a'}, Brier ${metrics.test.brierScore ?? 'n/a'}.`,
  );

  return {
    artifact,
    splitSummary: {
      strategy: split.strategy,
      totalRows: parsed.rows.length,
      trainRows: split.trainIdx.length,
      valRows: split.valIdx.length,
      testRows: split.testIdx.length,
      patientGroupCount: split.patientGroupCount,
    },
    metrics,
    logs,
  };
}

export function predictSingleWithArtifact(
  artifact: TrainedArtifactPayload,
  mappedFeatures: Record<string, string | number | boolean>,
): {
  probabilityPercent: number;
  predictedClass: string;
  classProbabilities: Record<string, number>;
} {
  const stringRow: Record<string, string> = {};
  for (const feat of artifact.featureNames) {
    const val = mappedFeatures[feat];
    if (val === undefined || val === null) stringRow[feat] = '';
    else if (typeof val === 'boolean') stringRow[feat] = val ? '1' : '0';
    else stringRow[feat] = String(val);
  }
  const raw = transformRowToRawNumeric(
    stringRow,
    artifact.featureNames,
    artifact.numericFeatures,
    artifact.categoricalFeatures,
    artifact.categoricalValueMap,
    artifact.trainImputeMedians,
    artifact.trainImputeModes,
  );
  const scaled = standardizeRow(raw, artifact.scalerMeans, artifact.scalerStds);
  const probs = predictProbMatrix(artifact, [scaled])[0];
  const classProbabilities: Record<string, number> = {};
  let bestIdx = 0;
  let bestP = -1;
  artifact.classLabels.forEach((lbl, idx) => {
    const p = probs[idx] ?? 0;
    classProbabilities[lbl] = Number(p.toFixed(4));
    if (p > bestP) {
      bestP = p;
      bestIdx = idx;
    }
  });
  const positiveProb = artifact.isBinary ? (probs[1] ?? bestP) : bestP;
  return {
    probabilityPercent: Number((positiveProb * 100).toFixed(1)),
    predictedClass: artifact.classLabels[bestIdx] ?? 'Positive',
    classProbabilities,
  };
}

export function sha256Buffer(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}
