import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IMAGING_CATALOGUE,
  computePixelQualityMetrics,
  sanitizeFileName,
  validateMedicalImageMeta,
} from './imageValidation';

test('IMAGING_CATALOGUE includes 6 modalities and keeps un-evaluated models inactive', () => {
  assert.equal(IMAGING_CATALOGUE.length, 6);
  for (const entry of IMAGING_CATALOGUE) {
    assert.equal(entry.modelActive, false);
    assert.ok(entry.qualityChecklist.length >= 3);
    assert.ok(entry.educationalGuide.length >= 2);
  }
});

test('validateMedicalImageMeta accepts valid chest X-ray PNG', () => {
  const res = validateMedicalImageMeta({
    fileName: 'sample_cxr.png',
    mimeType: 'image/png',
    sizeBytes: 512_000,
    widthPx: 1024,
    heightPx: 1024,
    modality: 'chest_xray',
  });
  assert.equal(res.valid, true);
  assert.equal(res.errors.length, 0);
  assert.deepEqual(res.targetTensorShape, [224, 224, 3]);
});

test('validateMedicalImageMeta rejects invalid MIME type and tiny resolution', () => {
  const res = validateMedicalImageMeta({
    fileName: 'scan.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 25_000,
    widthPx: 64,
    heightPx: 64,
    modality: 'dermatoscopy',
  });
  assert.equal(res.valid, false);
  assert.equal(res.errors.length, 2);
});

test('sanitizeFileName removes path traversal and unsafe characters', () => {
  assert.equal(sanitizeFileName('../../etc/passwd<script>.png'), 'passwd_script_.png');
});

test('computePixelQualityMetrics computes balanced vs dark/flat luminance honestly', () => {
  // 8x8 flat dark image
  const flatDark = new Uint8ClampedArray(8 * 8 * 4);
  for (let i = 0; i < 64; i++) {
    flatDark[i * 4] = 20;
    flatDark[i * 4 + 1] = 20;
    flatDark[i * 4 + 2] = 20;
    flatDark[i * 4 + 3] = 255;
  }
  const darkRes = computePixelQualityMetrics(flatDark, 8, 8);
  assert.equal(darkRes.exposureRating, 'Dark / Underexposed');
  assert.equal(darkRes.contrastRating, 'Low');
  assert.equal(darkRes.focusRating, 'Soft / Blurry');
  assert.equal(darkRes.histogram.length, 8);

  // 8x8 high-contrast checkerboard
  const checker = new Uint8ClampedArray(8 * 8 * 4);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const idx = (y * 8 + x) * 4;
      const block = (Math.floor(x / 2) + Math.floor(y / 2)) % 2;
      const val = block === 0 ? 40 : 210;
      checker[idx] = val;
      checker[idx + 1] = val;
      checker[idx + 2] = val;
      checker[idx + 3] = 255;
    }
  }
  const sharpRes = computePixelQualityMetrics(checker, 8, 8);
  assert.equal(sharpRes.exposureRating, 'Balanced');
  assert.equal(sharpRes.contrastRating, 'High');
  assert.equal(sharpRes.focusRating, 'Sharp');
});
