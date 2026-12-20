import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { VERIFIED_DATASET_CATALOG } from './mlDatasets.js';
import {
  downloadAndValidateDataset,
  getMlOverviewSummary,
  importTabularDatasetCsv,
  resetMlMemoryStateForTests,
  runTrainingJob,
  setTrainedModelActive,
} from './mlStore.js';
import { splitIndicesLeakFree } from './mlTrainer.js';

function makeTempMlEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medivision-ml-test-'));
  const prev = {
    MEDIVISION_ML_DIR: process.env.MEDIVISION_ML_DIR,
    MEDIVISION_ML_STORE_PATH: process.env.MEDIVISION_ML_STORE_PATH,
    MEDIVISION_STORE_PATH: process.env.MEDIVISION_STORE_PATH,
    MEDIVISION_DISABLE_DISK_PERSIST: process.env.MEDIVISION_DISABLE_DISK_PERSIST,
    SESSION_SECRET: process.env.SESSION_SECRET,
  };
  process.env.MEDIVISION_ML_DIR = path.join(dir, 'ml');
  process.env.MEDIVISION_ML_STORE_PATH = path.join(dir, 'ml-store.json');
  process.env.MEDIVISION_STORE_PATH = path.join(dir, 'store.json');
  process.env.MEDIVISION_DISABLE_DISK_PERSIST = '0';
  process.env.SESSION_SECRET = 'ml-test-session-secret-0123456789abcdef0123456789abcdef';
  resetMlMemoryStateForTests();

  return {
    dir,
    cleanup() {
      if (prev.MEDIVISION_ML_DIR !== undefined) process.env.MEDIVISION_ML_DIR = prev.MEDIVISION_ML_DIR;
      else delete process.env.MEDIVISION_ML_DIR;
      if (prev.MEDIVISION_ML_STORE_PATH !== undefined) process.env.MEDIVISION_ML_STORE_PATH = prev.MEDIVISION_ML_STORE_PATH;
      else delete process.env.MEDIVISION_ML_STORE_PATH;
      if (prev.MEDIVISION_STORE_PATH !== undefined) process.env.MEDIVISION_STORE_PATH = prev.MEDIVISION_STORE_PATH;
      else delete process.env.MEDIVISION_STORE_PATH;
      if (prev.MEDIVISION_DISABLE_DISK_PERSIST !== undefined) process.env.MEDIVISION_DISABLE_DISK_PERSIST = prev.MEDIVISION_DISABLE_DISK_PERSIST;
      else delete process.env.MEDIVISION_DISABLE_DISK_PERSIST;
      if (prev.SESSION_SECRET !== undefined) process.env.SESSION_SECRET = prev.SESSION_SECRET;
      else delete process.env.SESSION_SECRET;
      resetMlMemoryStateForTests();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

function buildClevelandCsv(rows = 90): string {
  const lines: string[] = [];
  for (let i = 0; i < rows; i += 1) {
    const pos = i % 2 === 1;
    const age = pos ? 58 + (i % 14) : 41 + (i % 12);
    const sex = pos ? 1 : i % 3 === 0 ? 1 : 0;
    const cp = pos ? 4 : (i % 3) + 1;
    const trestbps = pos ? 146 + (i % 20) : 114 + (i % 14);
    const chol = pos ? 265 + (i % 40) : 190 + (i % 25);
    const fbs = pos && i % 4 === 1 ? 1 : 0;
    const restecg = pos ? 2 : 0;
    const thalach = pos ? 124 + (i % 15) : 168 + (i % 15);
    const exang = pos ? 1 : 0;
    const oldpeak = pos ? (1.6 + (i % 5) * 0.3).toFixed(1) : '0.2';
    const slope = pos ? 2 : 1;
    const ca = i % 15 === 0 ? '?' : pos ? String((i % 3) + 1) : '0';
    const thal = i % 19 === 0 ? '?' : pos ? '7' : '3';
    const target = pos ? String((i % 4) + 1) : '0';
    lines.push([age, sex, cp, trestbps, chol, fbs, restecg, thalach, exang, oldpeak, slope, ca, thal, target].join(','));
  }
  return lines.join('\n');
}

function buildPimaCsv(rows = 90): string {
  const lines: string[] = [];
  for (let i = 0; i < rows; i += 1) {
    const pos = i % 3 === 0;
    const preg = pos ? 4 + (i % 4) : i % 3;
    const glucose = i % 12 === 0 ? 0 : pos ? 152 + (i % 30) : 92 + (i % 18);
    const bp = i % 10 === 0 ? 0 : pos ? 84 + (i % 12) : 68 + (i % 10);
    const skin = i % 7 === 0 ? 0 : pos ? 32 : 21;
    const insulin = i % 5 === 0 ? 0 : pos ? 185 : 75;
    const bmi = i % 14 === 0 ? 0 : pos ? (33.5 + (i % 5)).toFixed(1) : (23.2 + (i % 4)).toFixed(1);
    const dpf = pos ? '0.68' : '0.24';
    const age = pos ? 44 + (i % 15) : 25 + (i % 10);
    lines.push([preg, glucose, bp, skin, insulin, bmi, dpf, age, pos ? 1 : 0].join(','));
  }
  return lines.join('\n');
}

function buildParkinsonsCsv(): string {
  const header = [
    'name', 'MDVP:Fo(Hz)', 'MDVP:Fhi(Hz)', 'MDVP:Flo(Hz)', 'MDVP:Jitter(%)',
    'MDVP:Jitter(Abs)', 'MDVP:RAP', 'MDVP:PPQ', 'Jitter:DDP', 'MDVP:Shimmer',
    'MDVP:Shimmer(dB)', 'Shimmer:APQ3', 'Shimmer:APQ5', 'MDVP:APQ', 'Shimmer:DDA',
    'NHR', 'HNR', 'status', 'RPDE', 'DFA', 'spread1', 'spread2', 'D2', 'PPE',
  ].join(',');
  const lines = [header];
  for (let s = 1; s <= 12; s += 1) {
    const subj = `S${String(s).padStart(2, '0')}`;
    const pos = s % 2 === 0;
    for (let r = 1; r <= 5; r += 1) {
      const fo = pos ? 118 + s + r * 0.5 : 196 + s + r * 0.4;
      const jitter = pos ? 0.0085 : 0.0021;
      const hnr = pos ? 15.2 : 25.6;
      const ppe = pos ? 0.34 : 0.11;
      lines.push([
        `phon_R01_${subj}_${r}`,
        fo.toFixed(2), (fo + 20).toFixed(2), (fo - 18).toFixed(2),
        jitter.toFixed(5), '0.00005', '0.003', '0.003', '0.009',
        '0.03', '0.31', '0.015', '0.018', '0.025', '0.045',
        pos ? '0.03' : '0.005', hnr.toFixed(2), pos ? '1' : '0',
        pos ? '0.62' : '0.38', '0.72', pos ? '-4.1' : '-6.5',
        pos ? '0.28' : '0.12', pos ? '2.7' : '1.9', ppe.toFixed(3),
      ].join(','));
    }
  }
  return lines.join('\n');
}

function buildMaternalCsv(rows = 90): string {
  const header = 'Age,SystolicBP,DiastolicBP,BS,BodyTemp,HeartRate,RiskLevel';
  const lines = [header];
  for (let i = 0; i < rows; i += 1) {
    const tier = i % 3;
    if (tier === 0) {
      lines.push(`${22 + (i % 6)},110,70,6.8,98.0,72,low risk`);
    } else if (tier === 1) {
      lines.push(`${29 + (i % 6)},126,84,8.5,98.6,80,mid risk`);
    } else {
      lines.push(`${35 + (i % 8)},148,96,15.0,100.4,92,high risk`);
    }
  }
  return lines.join('\n');
}

test('Verified healthcare dataset catalog spans 50-100 datasets with unique IDs and complete governance metadata', () => {
  assert.ok(
    VERIFIED_DATASET_CATALOG.length >= 50 && VERIFIED_DATASET_CATALOG.length <= 100,
    `Expected 50-100 datasets, got ${VERIFIED_DATASET_CATALOG.length}`,
  );

  const ids = new Set<string>();
  const keys = new Set<string>();
  let imagingCount = 0;
  let riskCount = 0;
  let researchCount = 0;

  for (const d of VERIFIED_DATASET_CATALOG) {
    assert.ok(!ids.has(d.id), `Duplicate id ${d.id}`);
    assert.ok(!keys.has(d.key), `Duplicate key ${d.key}`);
    ids.add(d.id);
    keys.add(d.key);

    assert.ok(d.sourceUrl.startsWith('https://'), `Dataset ${d.id} missing https sourceUrl`);
    assert.ok(d.license.trim().length > 2, `Dataset ${d.id} missing license`);
    assert.ok(d.knownLimitationsAndBiases.trim().length > 10, `Dataset ${d.id} missing limitations`);
    assert.ok(d.splitStrategy.trim().length > 5, `Dataset ${d.id} missing splitStrategy`);

    if (d.category === 'Medical Imaging') imagingCount += 1;
    else if (d.category === 'Healthcare Risk Prediction') riskCount += 1;
    else if (d.category === 'Healthcare Research') researchCount += 1;
  }

  assert.ok(imagingCount >= 15, `Expected >=15 imaging datasets, got ${imagingCount}`);
  assert.ok(riskCount >= 15, `Expected >=15 risk datasets, got ${riskCount}`);
  assert.ok(researchCount >= 10, `Expected >=10 research datasets, got ${researchCount}`);
});

test('Honest download gating blocks credentialed DUA and registration-gated datasets', async () => {
  const env = makeTempMlEnv();
  try {
    const mimic = await downloadAndValidateDataset('mimic-iv');
    assert.equal(mimic.ok, false);
    if (!mimic.ok) {
      assert.equal(mimic.status, 400);
      assert.match(mimic.error, /credentialed|DUA|authentication/i);
    }

    const ham = await downloadAndValidateDataset('ham10000');
    assert.equal(ham.ok, false);
    if (!ham.ok) {
      assert.equal(ham.status, 400);
      assert.match(ham.error, /interactive portal|registration|archive/i);
    }
  } finally {
    env.cleanup();
  }
});

test('Tabular CSV validation, leak-free patient-ID splitting, multi-algorithm training, and blocked imaging jobs', () => {
  const env = makeTempMlEnv();
  try {
    const impHeart = importTabularDatasetCsv('uci-heart-cleveland', buildClevelandCsv(96));
    assert.equal(impHeart.ok, true);
    if (impHeart.ok) {
      assert.equal(impHeart.dataset.validated, true);
      assert.equal(impHeart.dataset.trainingReady, true);
      assert.equal(impHeart.dataset.localEvidence?.parsedRows, 96);
      assert.ok((impHeart.dataset.localEvidence?.missingValueCount ?? 0) > 0);
    }

    const logRegRes = runTrainingJob({
      datasetId: 'uci-heart-cleveland',
      algorithm: 'logistic_regression',
    });
    assert.equal(logRegRes.ok, true);
    if (logRegRes.ok) {
      assert.equal(logRegRes.job.status, 'completed');
      assert.ok(logRegRes.model);
      const m = logRegRes.model!;
      assert.equal(m.validated, true);
      assert.equal(m.active, false);
      assert.ok(m.metrics.train.accuracy >= 0.7 && m.metrics.test.accuracy >= 0.7);
      assert.ok(m.metrics.test.rocAuc !== null && m.metrics.test.rocAuc >= 0.7);
      assert.ok(m.metrics.test.calibrationBins.length > 0);
      assert.ok(fs.existsSync(m.artifactPath));
    }

    const rfRes = runTrainingJob({
      datasetId: 'uci-heart-cleveland',
      algorithm: 'random_forest',
      hyperparameters: { nEstimators: 15, maxDepth: 4 },
    });
    assert.equal(rfRes.ok, true);
    if (rfRes.ok && rfRes.model) {
      assert.equal(rfRes.job.status, 'completed');
      assert.ok(rfRes.model.metrics.test.f1Score >= 0.65);
    }

    const impPima = importTabularDatasetCsv('pima-indians-diabetes', buildPimaCsv(90));
    assert.equal(impPima.ok, true);
    if (impPima.ok) {
      assert.ok((impPima.dataset.localEvidence?.missingValueCount ?? 0) > 10);
    }
    const gbRes = runTrainingJob({
      datasetId: 'pima-indians-diabetes',
      algorithm: 'gradient_boosting',
      hyperparameters: { nEstimators: 15, maxDepth: 3 },
    });
    assert.equal(gbRes.ok, true);
    if (gbRes.ok && gbRes.model) {
      assert.equal(gbRes.job.status, 'completed');
      assert.ok(gbRes.model.metrics.test.brierScore !== null);
    }

    const impMat = importTabularDatasetCsv('uci-maternal-health-risk', buildMaternalCsv(90));
    assert.equal(impMat.ok, true);
    const matRes = runTrainingJob({
      datasetId: 'uci-maternal-health-risk',
      algorithm: 'logistic_regression',
    });
    assert.equal(matRes.ok, true);
    if (matRes.ok && matRes.model) {
      assert.equal(matRes.model.taskType, 'tabular_multiclass');
      assert.equal(matRes.model.metrics.test.confusionMatrix.labels.length, 3);
      assert.ok(matRes.model.metrics.test.accuracy >= 0.7);
    }

    const parkCsv = buildParkinsonsCsv();
    const impPark = importTabularDatasetCsv('uci-parkinsons', parkCsv);
    assert.equal(impPark.ok, true);
    const groupIds: string[] = [];
    const labels: number[] = [];
    for (let s = 1; s <= 12; s += 1) {
      for (let r = 1; r <= 5; r += 1) {
        groupIds.push(`S${String(s).padStart(2, '0')}`);
        labels.push(s % 2 === 0 ? 1 : 0);
      }
    }
    const split = splitIndicesLeakFree(labels, groupIds, 0.17, 0.17, 42);
    assert.equal(split.patientGroupCount, 12);
    const trainGroups = new Set(split.trainIdx.map((idx) => groupIds[idx]));
    const valGroups = new Set(split.valIdx.map((idx) => groupIds[idx]));
    const testGroups = new Set(split.testIdx.map((idx) => groupIds[idx]));
    for (const g of trainGroups) {
      assert.equal(valGroups.has(g), false, `Subject ${g} leaked from train to val`);
      assert.equal(testGroups.has(g), false, `Subject ${g} leaked from train to test`);
    }
    for (const g of valGroups) {
      assert.equal(testGroups.has(g), false, `Subject ${g} leaked from val to test`);
    }

    const cnnRes = runTrainingJob({
      datasetId: 'nih-cxr14',
      algorithm: 'cnn_densenet121',
    });
    assert.equal(cnnRes.ok, true);
    if (cnnRes.ok) {
      assert.equal(cnnRes.job.status, 'blocked');
      assert.equal(cnnRes.model, undefined);
      assert.match(cnnRes.job.blockedReason ?? '', /GPU|CUDA|PyTorch|archive/i);
    }

    const badActivate = setTrainedModelActive('mdl-does-not-exist', true);
    assert.equal(badActivate.ok, false);
    if (!badActivate.ok) assert.equal(badActivate.status, 404);

    const overview = getMlOverviewSummary();
    assert.equal(overview.validatedModelsCount, 4);
    assert.equal(overview.activeModelsCount, 0);
  } finally {
    env.cleanup();
  }
});

test('HTTP RBAC, Admin ML endpoints, and safe experimental ML supplement integration in Risk Assessments', async () => {
  const env = makeTempMlEnv();
  const { createApiApp } = await import('./app.js');
  const app = createApiApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const adminSetup = await fetch(`${baseUrl}/api/auth/setup-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'ML Admin',
        email: 'mladmin@testclinic.org',
        username: 'ml_admin',
        password: 'AdminPassword#2026',
        confirmPassword: 'AdminPassword#2026',
      }),
    });
    assert.equal(adminSetup.status, 201);
    const { token: adminToken } = (await adminSetup.json()) as { token: string };

    const regPatient = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'ML Patient',
        email: 'mlpatient@testclinic.org',
        password: 'PatientPassword#2026',
        requestedRole: 'USER',
      }),
    });
    assert.equal(regPatient.status, 201);
    const loginPatient = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'mlpatient@testclinic.org',
        password: 'PatientPassword#2026',
        expectedRole: 'USER',
      }),
    });
    assert.equal(loginPatient.status, 200);
    const { token: patientToken } = (await loginPatient.json()) as { token: string };

    const regPro = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Dr. ML',
        email: 'mldoctor@testclinic.org',
        password: 'DoctorPassword#2026',
        requestedRole: 'HEALTHCARE_PROFESSIONAL',
        professionalDetails: {
          licenseNumber: 'MD-5001',
          specialty: 'Cardiology',
          institution: 'Heart Lab',
        },
      }),
    });
    assert.equal(regPro.status, 201);
    const { user: proUser } = (await regPro.json()) as { user: { uid: string } };
    const approveRes = await fetch(`${baseUrl}/api/admin/users/${proUser.uid}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(approveRes.status, 200);

    const loginPro = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'mldoctor@testclinic.org',
        password: 'DoctorPassword#2026',
      }),
    });
    assert.equal(loginPro.status, 200);
    const { token: proToken } = (await loginPro.json()) as { token: string };

    const unauthOverview = await fetch(`${baseUrl}/api/admin/ml/overview`);
    assert.equal(unauthOverview.status, 401);

    const userDatasets = await fetch(`${baseUrl}/api/admin/datasets`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    });
    assert.equal(userDatasets.status, 403);

    const proTrain = await fetch(`${baseUrl}/api/admin/ml/train`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${proToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ datasetId: 'uci-heart-cleveland', algorithm: 'logistic_regression' }),
    });
    assert.equal(proTrain.status, 403);

    const assessBefore = await fetch(`${baseUrl}/api/assessments/run`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assessmentId: 'heart_disease',
        inputs: { age: 59, systolicBp: 148, cholesterol: 268, highGlucose: true, smoker: false, exerciseAngina: true },
      }),
    });
    assert.equal(assessBefore.status, 200);
    const assessBeforeBody = (await assessBefore.json()) as {
      result: { scoreLabel: string; riskBand: string };
      mlSupplement: { available: boolean; status: string; estimatedProbabilityPercent?: number };
    };
    assert.ok(assessBeforeBody.result.scoreLabel.length > 0);
    assert.equal(assessBeforeBody.mlSupplement.available, false);
    assert.equal(assessBeforeBody.mlSupplement.status, 'inactive');
    assert.equal(assessBeforeBody.mlSupplement.estimatedProbabilityPercent, undefined);

    const importRes = await fetch(`${baseUrl}/api/admin/datasets/uci-heart-cleveland/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvText: buildClevelandCsv(96) }),
    });
    assert.equal(importRes.status, 200);

    const trainRes = await fetch(`${baseUrl}/api/admin/ml/train`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ datasetId: 'uci-heart-cleveland', algorithm: 'logistic_regression' }),
    });
    assert.equal(trainRes.status, 201);
    const trainBody = (await trainRes.json()) as { model: { id: string; validated: boolean } };
    assert.equal(trainBody.model.validated, true);

    const actRes = await fetch(`${baseUrl}/api/admin/ml/models/${trainBody.model.id}/activate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(actRes.status, 200);

    const assessAfter = await fetch(`${baseUrl}/api/assessments/run`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assessmentId: 'heart_disease',
        inputs: { age: 59, systolicBp: 148, cholesterol: 268, highGlucose: true, smoker: false, exerciseAngina: true },
      }),
    });
    assert.equal(assessAfter.status, 200);
    const assessAfterBody = (await assessAfter.json()) as {
      result: { scoreLabel: string; riskBand: string };
      mlSupplement: {
        available: boolean;
        status: string;
        estimatedProbabilityPercent?: number;
        testRocAuc?: number | null;
        disclaimer: string;
      };
    };
    assert.equal(assessAfterBody.result.scoreLabel, assessBeforeBody.result.scoreLabel);
    assert.equal(assessAfterBody.mlSupplement.available, true);
    assert.equal(assessAfterBody.mlSupplement.status, 'active_experimental_ml');
    assert.ok(
      assessAfterBody.mlSupplement.estimatedProbabilityPercent !== undefined &&
        assessAfterBody.mlSupplement.estimatedProbabilityPercent >= 0 &&
        assessAfterBody.mlSupplement.estimatedProbabilityPercent <= 100,
    );
    assert.ok(assessAfterBody.mlSupplement.testRocAuc !== null);
    assert.match(assessAfterBody.mlSupplement.disclaimer, /experimental|non-diagnostic/i);
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    env.cleanup();
  }
});
