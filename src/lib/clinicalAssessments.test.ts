import assert from 'node:assert/strict';
import test from 'node:test';
import { CLINICAL_ASSESSMENT_DEFS, runClinicalAssessment } from './clinicalAssessments.js';

test('all 13 clinical assessment definitions exist with unique IDs and valid fields', () => {
  assert.equal(CLINICAL_ASSESSMENT_DEFS.length, 13);
  const ids = new Set(CLINICAL_ASSESSMENT_DEFS.map((d) => d.id));
  assert.equal(ids.size, 13);
  for (const def of CLINICAL_ASSESSMENT_DEFS) {
    assert.ok(def.fields.length >= 4, `${def.id} should have at least 4 inputs`);
    const result = runClinicalAssessment(def.id, {});
    assert.equal(result.assessmentId, def.id);
    assert.ok(result.score >= 0 && result.score <= 100);
    assert.ok(['low', 'moderate', 'elevated'].includes(result.riskBand));
    assert.ok(result.recommendations.length > 0);
    assert.ok(result.monitoringGuidance.length > 0);
    assert.ok(result.disclaimer.toLowerCase().includes('non-ml') || result.disclaimer.toLowerCase().includes('rule-based'));
  }
});

test('hypertension assessment triggers emergency alert at crisis BP', () => {
  const res = runClinicalAssessment('hypertension', { systolicBp: 185, diastolicBp: 122 });
  assert.equal(res.riskBand, 'elevated');
  assert.ok(res.emergencyAlert && res.emergencyAlert.includes('112'));
});

test('obesity metabolic assessment computes BMI & Asian-Indian cutoffs', () => {
  const res = runClinicalAssessment('obesity_metabolic', {
    heightCm: 170,
    weightKg: 75,
    waistCm: 92,
    asianIndianCutoffs: true,
  });
  assert.ok(res.scoreLabel.includes('26'));
  assert.ok(res.methodology.includes('Asian-Indian'));
});
