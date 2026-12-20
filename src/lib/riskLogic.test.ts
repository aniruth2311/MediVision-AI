import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessHeartDiseaseRisk,
  assessDiabetesRisk,
  assessHypertensionRisk,
  assessRespiratoryRisk,
  assessVitalityRisk,
  classifyRisk,
  validateHeartInput,
  validateDiabetesInput,
  validateHypertensionInput,
  validateRespiratoryInput,
  validateVitalityInput,
} from './riskLogic';

test('classifyRisk maps probabilities to expected bands', () => {
  assert.equal(classifyRisk(10), 'low');
  assert.equal(classifyRisk(25), 'moderate');
  assert.equal(classifyRisk(54.9), 'moderate');
  assert.equal(classifyRisk(55), 'elevated');
  assert.equal(classifyRisk(92), 'elevated');
});

test('validateHeartInput rejects out-of-range measurements', () => {
  const errors = validateHeartInput({
    age: 12,
    restingBp: 400,
    cholesterol: 50,
    maxHeartRate: 300,
    fastingBloodSugarHigh: false,
    exerciseAngina: false,
    stDepression: -1,
  });
  assert.equal(errors.length, 5);
});

test('assessHeartDiseaseRisk returns lower score for favorable inputs than high-risk inputs', () => {
  const low = assessHeartDiseaseRisk({
    age: 34,
    restingBp: 112,
    cholesterol: 175,
    maxHeartRate: 178,
    fastingBloodSugarHigh: false,
    exerciseAngina: false,
    stDepression: 0.1,
  });
  const high = assessHeartDiseaseRisk({
    age: 68,
    restingBp: 168,
    cholesterol: 310,
    maxHeartRate: 112,
    fastingBloodSugarHigh: true,
    exerciseAngina: true,
    stDepression: 3.2,
  });
  assert.ok(low.probabilityPercent < high.probabilityPercent);
  assert.equal(low.riskCategory, 'low');
  assert.equal(high.riskCategory, 'elevated');
  assert.equal(low.contributions.length, 7);
});

test('validateDiabetesInput rejects invalid BMI and glucose', () => {
  const errors = validateDiabetesInput({
    age: 40,
    glucose: 15,
    bloodPressure: 75,
    bmi: 90,
    pregnancies: 0,
    pedigreeFunction: 0.5,
  });
  assert.equal(errors.length, 2);
});

test('assessDiabetesRisk computes monotonic response to glucose elevation', () => {
  const baseline = assessDiabetesRisk({
    age: 32,
    glucose: 92,
    bloodPressure: 70,
    bmi: 22.5,
    pregnancies: 1,
    pedigreeFunction: 0.25,
  });
  const elevated = assessDiabetesRisk({
    age: 54,
    glucose: 196,
    bloodPressure: 88,
    bmi: 36.2,
    pregnancies: 3,
    pedigreeFunction: 0.92,
  });
  assert.ok(baseline.probabilityPercent < 25);
  assert.ok(elevated.probabilityPercent >= 55);
  assert.equal(elevated.riskCategory, 'elevated');
});

test('assessHypertensionRisk validates and separates optimal vs elevated vascular load', () => {
  assert.ok(
    validateHypertensionInput({
      age: 10,
      systolicBp: 300,
      diastolicBp: 20,
      bmi: 24,
      dailySodiumMg: 2000,
      weeklyExerciseMins: 150,
      familyHistory: false,
    }).length >= 3,
  );
  const low = assessHypertensionRisk({
    age: 30,
    systolicBp: 112,
    diastolicBp: 72,
    bmi: 22,
    dailySodiumMg: 1600,
    weeklyExerciseMins: 210,
    familyHistory: false,
  });
  const high = assessHypertensionRisk({
    age: 62,
    systolicBp: 158,
    diastolicBp: 98,
    bmi: 33,
    dailySodiumMg: 4200,
    weeklyExerciseMins: 30,
    familyHistory: true,
  });
  assert.ok(low.probabilityPercent < high.probabilityPercent);
  assert.equal(low.modelType, 'hypertension');
});

test('assessRespiratoryRisk validates and ranks airway load accurately', () => {
  assert.ok(
    validateRespiratoryInput({
      age: 40,
      smokingPackYears: -5,
      restingSpO2: 50,
      dailyAirQualityIndex: 700,
      shortnessOfBreathScore: 9,
      persistentCough: false,
    }).length >= 4,
  );
  const clear = assessRespiratoryRisk({
    age: 32,
    smokingPackYears: 0,
    restingSpO2: 99,
    dailyAirQualityIndex: 35,
    shortnessOfBreathScore: 0,
    persistentCough: false,
  });
  const strained = assessRespiratoryRisk({
    age: 66,
    smokingPackYears: 30,
    restingSpO2: 92,
    dailyAirQualityIndex: 185,
    shortnessOfBreathScore: 3,
    persistentCough: true,
  });
  assert.ok(clear.probabilityPercent < strained.probabilityPercent);
  assert.equal(strained.riskCategory, 'elevated');
});

test('assessVitalityRisk validates and rewards balanced sleep, fitness, and waist ratio', () => {
  assert.ok(
    validateVitalityInput({
      age: 30,
      bmi: 22,
      waistHeightRatio: 0.1,
      sleepHours: 1,
      weeklyExerciseMins: -10,
      restingHeartRate: 20,
      stressLevel: 15,
    }).length >= 4,
  );
  const balanced = assessVitalityRisk({
    age: 34,
    bmi: 22.5,
    waistHeightRatio: 0.45,
    sleepHours: 7.5,
    weeklyExerciseMins: 220,
    restingHeartRate: 58,
    stressLevel: 2,
  });
  const strained = assessVitalityRisk({
    age: 52,
    bmi: 33.5,
    waistHeightRatio: 0.65,
    sleepHours: 4.5,
    weeklyExerciseMins: 20,
    restingHeartRate: 88,
    stressLevel: 9,
  });
  assert.ok(balanced.probabilityPercent < strained.probabilityPercent);
  assert.equal(balanced.riskCategory, 'low');
});
