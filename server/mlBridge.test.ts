import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getMlServiceStatus, inspectMedicalImage } from './mlBridge.js';
import { resetMlMemoryStateForTests } from './mlStore.js';

test('getMlServiceStatus runs self-contained without any external inference URL dependency', async () => {
  const prevDir = process.env.MEDIVISION_ML_DIR;
  const prevStore = process.env.MEDIVISION_ML_STORE_PATH;
  const prevDisable = process.env.MEDIVISION_DISABLE_DISK_PERSIST;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medivision-bridge-test-'));
  process.env.MEDIVISION_ML_DIR = path.join(tmpDir, 'ml');
  process.env.MEDIVISION_ML_STORE_PATH = path.join(tmpDir, 'ml-store.json');
  process.env.MEDIVISION_DISABLE_DISK_PERSIST = '1';
  resetMlMemoryStateForTests();

  try {
    const status = await getMlServiceStatus();
    assert.equal(status.selfContained, true);
    assert.equal(status.externalInferenceRemoved, true);
    assert.equal(status.mode, 'self_contained_awaiting_training');
    assert.ok(status.overview.totalIdentified >= 50 && status.overview.totalIdentified <= 100);

    for (const state of Object.values(status.imaging)) {
      assert.equal(state.available, false);
      assert.match(state.statusLabel, /blocked|awaiting GPU/i);
    }
    for (const state of Object.values(status.risk)) {
      assert.equal(state.available, false);
      assert.match(state.statusLabel, /Rule-based baseline/i);
    }
  } finally {
    if (prevDir !== undefined) process.env.MEDIVISION_ML_DIR = prevDir;
    else delete process.env.MEDIVISION_ML_DIR;
    if (prevStore !== undefined) process.env.MEDIVISION_ML_STORE_PATH = prevStore;
    else delete process.env.MEDIVISION_ML_STORE_PATH;
    if (prevDisable !== undefined) process.env.MEDIVISION_DISABLE_DISK_PERSIST = prevDisable;
    else delete process.env.MEDIVISION_DISABLE_DISK_PERSIST;
    resetMlMemoryStateForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('inspectMedicalImage keeps automated predictions null when no local imaging CNN checkpoint exists', async () => {
  const res = await inspectMedicalImage({
    fileName: 'chest_scan.png',
    mimeType: 'image/png',
    sizeBytes: 180000,
    widthPx: 512,
    heightPx: 512,
    modality: 'chest_xray',
  });
  assert.equal(res.status, 'local_quality_only');
  assert.equal(res.modelInfo.checkpointPresent, false);
  assert.equal(res.modelInfo.modelActive, false);
  assert.equal(res.predictions, null);
  assert.match(res.notice, /no trained imaging CNN checkpoint/i);
});
