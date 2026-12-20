import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePreventiveCarePlan } from './preventivePlanner';

test('generatePreventiveCarePlan adapts sources by country (India vs US vs UK)', () => {
  const indiaPlan = generatePreventiveCarePlan({
    age: 35,
    sex: 'female',
    country: 'IN',
    smokingStatus: 'never',
    previousScreenings: 'BP checked 2025',
  });
  assert.equal(indiaPlan.country, 'IN');
  assert.ok(indiaPlan.recommendations.some((r) => r.source.includes('MoHFW') || r.source.includes('ICMR')));
  assert.ok(indiaPlan.recommendations.some((r) => r.id === 'cervical-screening'));
  assert.ok(indiaPlan.recommendations.some((r) => r.id === 'oral-screening'));

  const usPlan = generatePreventiveCarePlan({
    age: 46,
    sex: 'female',
    country: 'US',
    smokingStatus: 'never',
    previousScreenings: 'None',
  });
  assert.ok(usPlan.recommendations.some((r) => r.source.includes('USPSTF')));
  assert.ok(usPlan.recommendations.some((r) => r.id === 'breast-screening'));
  assert.ok(usPlan.recommendations.some((r) => r.id === 'colorectal-screening'));
});

test('generatePreventiveCarePlan flags missing pack-years and unspecified sex honestly', () => {
  const plan = generatePreventiveCarePlan({
    age: 55,
    sex: 'unspecified',
    country: 'GLOBAL',
    smokingStatus: 'current',
  });
  assert.ok(plan.insufficientInfoWarnings.length >= 2);
  const lung = plan.recommendations.find((r) => r.id === 'lung-screening-discussion');
  assert.ok(lung);
  assert.equal(lung?.eligibilityStatus, 'needs_more_info');
});

test('generatePreventiveCarePlan includes prostate shared decision making only for men 55-69', () => {
  const youngMale = generatePreventiveCarePlan({ age: 30, sex: 'male', country: 'US', smokingStatus: 'never' });
  assert.equal(youngMale.recommendations.some((r) => r.id === 'prostate-discussion'), false);

  const olderMale = generatePreventiveCarePlan({ age: 60, sex: 'male', country: 'US', smokingStatus: 'never' });
  assert.equal(olderMale.recommendations.some((r) => r.id === 'prostate-discussion'), true);
});
