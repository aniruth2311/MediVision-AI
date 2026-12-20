export type RiskCategory = 'low' | 'moderate' | 'elevated';

export type RiskModelType =
  | 'heart_disease'
  | 'diabetes'
  | 'hypertension'
  | 'respiratory_wellness'
  | 'vitality_index';

export interface HeartDiseaseInput {
  age: number;
  restingBp: number;
  cholesterol: number;
  maxHeartRate: number;
  fastingBloodSugarHigh: boolean;
  exerciseAngina: boolean;
  stDepression: number;
}

export interface DiabetesInput {
  age: number;
  glucose: number;
  bloodPressure: number;
  bmi: number;
  pregnancies: number;
  pedigreeFunction: number;
}

export interface HypertensionInput {
  age: number;
  systolicBp: number;
  diastolicBp: number;
  bmi: number;
  dailySodiumMg: number;
  weeklyExerciseMins: number;
  familyHistory: boolean;
}

export interface RespiratoryInput {
  age: number;
  smokingPackYears: number;
  restingSpO2: number;
  dailyAirQualityIndex: number;
  shortnessOfBreathScore: number; // 0-4 mMRC scale
  persistentCough: boolean;
}

export interface VitalityInput {
  age: number;
  bmi: number;
  waistHeightRatio: number;
  sleepHours: number;
  weeklyExerciseMins: number;
  restingHeartRate: number;
  stressLevel: number; // 1-10
}

export interface FeatureContribution {
  feature: string;
  valueLabel: string;
  contribution: number;
  direction: 'increases' | 'decreases' | 'neutral';
}

export interface RiskAssessmentResult {
  modelType: RiskModelType;
  modelLabel: string;
  modelOrigin: string;
  probabilityPercent: number;
  riskCategory: RiskCategory;
  disclaimer: string;
  summary: string;
  guidance: string[];
  contributions: FeatureContribution[];
}

export function sigmoid(z: number): number {
  const clamped = Math.max(-20, Math.min(20, z));
  return 1 / (1 + Math.exp(-clamped));
}

export function classifyRisk(probabilityPercent: number): RiskCategory {
  if (probabilityPercent < 25) return 'low';
  if (probabilityPercent < 55) return 'moderate';
  return 'elevated';
}

export function validateHeartInput(input: HeartDiseaseInput): string[] {
  const errors: string[] = [];
  if (!Number.isFinite(input.age) || input.age < 20 || input.age > 100) errors.push('Age must be between 20 and 100 years.');
  if (!Number.isFinite(input.restingBp) || input.restingBp < 80 || input.restingBp > 220) errors.push('Resting blood pressure must be between 80 and 220 mmHg.');
  if (!Number.isFinite(input.cholesterol) || input.cholesterol < 100 || input.cholesterol > 500) errors.push('Serum cholesterol must be between 100 and 500 mg/dL.');
  if (!Number.isFinite(input.maxHeartRate) || input.maxHeartRate < 60 || input.maxHeartRate > 220) errors.push('Maximum heart rate must be between 60 and 220 bpm.');
  if (!Number.isFinite(input.stDepression) || input.stDepression < 0 || input.stDepression > 6.5) errors.push('ST depression must be between 0.0 and 6.5.');
  return errors;
}

export function assessHeartDiseaseRisk(input: HeartDiseaseInput): RiskAssessmentResult {
  const errors = validateHeartInput(input);
  if (errors.length > 0) throw new Error(errors.join(' '));

  const contributions: FeatureContribution[] = [
    { feature: 'Age', valueLabel: `${Math.round(input.age)} yrs`, contribution: Number((((input.age - 52) / 10) * 0.42).toFixed(3)), direction: input.age > 54 ? 'increases' : input.age < 48 ? 'decreases' : 'neutral' },
    { feature: 'Resting Blood Pressure', valueLabel: `${Math.round(input.restingBp)} mmHg`, contribution: Number((((input.restingBp - 128) / 20) * 0.34).toFixed(3)), direction: input.restingBp >= 135 ? 'increases' : input.restingBp <= 120 ? 'decreases' : 'neutral' },
    { feature: 'Serum Cholesterol', valueLabel: `${Math.round(input.cholesterol)} mg/dL`, contribution: Number((((input.cholesterol - 210) / 45) * 0.28).toFixed(3)), direction: input.cholesterol >= 230 ? 'increases' : input.cholesterol <= 195 ? 'decreases' : 'neutral' },
    { feature: 'Max Heart Rate', valueLabel: `${Math.round(input.maxHeartRate)} bpm`, contribution: Number((((152 - input.maxHeartRate) / 22) * 0.38).toFixed(3)), direction: input.maxHeartRate < 140 ? 'increases' : input.maxHeartRate > 160 ? 'decreases' : 'neutral' },
    { feature: 'ST Depression', valueLabel: `${input.stDepression.toFixed(1)}`, contribution: Number((((input.stDepression - 0.8) / 1.0) * 0.56).toFixed(3)), direction: input.stDepression >= 1.2 ? 'increases' : input.stDepression <= 0.4 ? 'decreases' : 'neutral' },
    { feature: 'Fasting Sugar >120', valueLabel: input.fastingBloodSugarHigh ? 'Yes' : 'No', contribution: input.fastingBloodSugarHigh ? 0.25 : -0.06, direction: input.fastingBloodSugarHigh ? 'increases' : 'neutral' },
    { feature: 'Exercise Angina', valueLabel: input.exerciseAngina ? 'Yes' : 'No', contribution: input.exerciseAngina ? 0.72 : -0.18, direction: input.exerciseAngina ? 'increases' : 'decreases' },
  ];

  const logOdds = contributions.reduce((acc, item) => acc + item.contribution, -0.78);
  const probabilityPercent = Number((sigmoid(logOdds) * 100).toFixed(1));
  const riskCategory = classifyRisk(probabilityPercent);
  const topFactor = [...contributions].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))[0];

  return {
    modelType: 'heart_disease',
    modelLabel: 'Cardiovascular Health Assessment',
    modelOrigin: 'Structured after UCI Heart Disease (Cleveland) public feature schema (illustrative educational weights)',
    probabilityPercent,
    riskCategory,
    disclaimer: 'Educational wellness estimate only — not a medical diagnosis.',
    summary: `Cardiovascular estimate is ${probabilityPercent}% (${riskCategory}). Strongest contributor: ${topFactor.feature}.`,
    guidance: [
      'Schedule periodic blood pressure and fasting lipid panels with a primary clinician.',
      'Aim for at least 150 minutes of moderate aerobic activity per week alongside a balanced heart-healthy diet.',
    ],
    contributions,
  };
}

export function validateDiabetesInput(input: DiabetesInput): string[] {
  const errors: string[] = [];
  if (!Number.isFinite(input.age) || input.age < 18 || input.age > 100) errors.push('Age must be between 18 and 100 years.');
  if (!Number.isFinite(input.glucose) || input.glucose < 50 || input.glucose > 300) errors.push('Plasma glucose must be between 50 and 300 mg/dL.');
  if (!Number.isFinite(input.bloodPressure) || input.bloodPressure < 40 || input.bloodPressure > 150) errors.push('Diastolic blood pressure must be between 40 and 150 mmHg.');
  if (!Number.isFinite(input.bmi) || input.bmi < 12 || input.bmi > 65) errors.push('BMI must be between 12 and 65 kg/m2.');
  if (!Number.isFinite(input.pregnancies) || input.pregnancies < 0 || input.pregnancies > 20) errors.push('Pregnancies count must be between 0 and 20.');
  if (!Number.isFinite(input.pedigreeFunction) || input.pedigreeFunction < 0.05 || input.pedigreeFunction > 2.5) errors.push('Diabetes pedigree function must be between 0.05 and 2.50.');
  return errors;
}

export function assessDiabetesRisk(input: DiabetesInput): RiskAssessmentResult {
  const errors = validateDiabetesInput(input);
  if (errors.length > 0) throw new Error(errors.join(' '));

  const contributions: FeatureContribution[] = [
    { feature: 'Plasma Glucose', valueLabel: `${Math.round(input.glucose)} mg/dL`, contribution: Number((((input.glucose - 118) / 28) * 0.85).toFixed(3)), direction: input.glucose >= 126 ? 'increases' : input.glucose < 105 ? 'decreases' : 'neutral' },
    { feature: 'Body Mass Index (BMI)', valueLabel: `${input.bmi.toFixed(1)} kg/m²`, contribution: Number((((input.bmi - 27) / 6) * 0.48).toFixed(3)), direction: input.bmi >= 30 ? 'increases' : input.bmi < 25 ? 'decreases' : 'neutral' },
    { feature: 'Age', valueLabel: `${Math.round(input.age)} yrs`, contribution: Number((((input.age - 33) / 14) * 0.29).toFixed(3)), direction: input.age >= 40 ? 'increases' : input.age < 28 ? 'decreases' : 'neutral' },
    { feature: 'Diastolic Blood Pressure', valueLabel: `${Math.round(input.bloodPressure)} mmHg`, contribution: Number((((input.bloodPressure - 74) / 14) * 0.16).toFixed(3)), direction: input.bloodPressure >= 85 ? 'increases' : input.bloodPressure < 70 ? 'decreases' : 'neutral' },
    { feature: 'Family History Index', valueLabel: input.pedigreeFunction.toFixed(2), contribution: Number((((input.pedigreeFunction - 0.45) / 0.35) * 0.31).toFixed(3)), direction: input.pedigreeFunction >= 0.65 ? 'increases' : input.pedigreeFunction <= 0.3 ? 'decreases' : 'neutral' },
    { feature: 'Pregnancies', valueLabel: `${Math.round(input.pregnancies)}`, contribution: Number((((input.pregnancies - 2) / 3) * 0.19).toFixed(3)), direction: input.pregnancies >= 4 ? 'increases' : 'neutral' },
  ];

  const logOdds = contributions.reduce((acc, item) => acc + item.contribution, -0.92);
  const probabilityPercent = Number((sigmoid(logOdds) * 100).toFixed(1));
  const riskCategory = classifyRisk(probabilityPercent);
  const topFactor = [...contributions].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))[0];

  return {
    modelType: 'diabetes',
    modelLabel: 'Metabolic & Diabetes Assessment',
    modelOrigin: 'Structured after Pima Indians Diabetes public feature schema (illustrative educational weights)',
    probabilityPercent,
    riskCategory,
    disclaimer: 'Educational wellness estimate only — not a medical diagnosis.',
    summary: `Metabolic risk estimate is ${probabilityPercent}% (${riskCategory}). Strongest contributor: ${topFactor.feature}.`,
    guidance: [
      'Discuss HbA1c or fasting plasma glucose screening with your healthcare provider.',
      'Prioritize fiber-rich meals, steady physical activity, and restorative sleep to support insulin sensitivity.',
    ],
    contributions,
  };
}

export function validateHypertensionInput(input: HypertensionInput): string[] {
  const errors: string[] = [];
  if (!Number.isFinite(input.age) || input.age < 18 || input.age > 100) errors.push('Age must be between 18 and 100 years.');
  if (!Number.isFinite(input.systolicBp) || input.systolicBp < 80 || input.systolicBp > 230) errors.push('Systolic BP must be between 80 and 230 mmHg.');
  if (!Number.isFinite(input.diastolicBp) || input.diastolicBp < 45 || input.diastolicBp > 140) errors.push('Diastolic BP must be between 45 and 140 mmHg.');
  if (!Number.isFinite(input.bmi) || input.bmi < 12 || input.bmi > 65) errors.push('BMI must be between 12 and 65 kg/m².');
  if (!Number.isFinite(input.dailySodiumMg) || input.dailySodiumMg < 500 || input.dailySodiumMg > 8000) errors.push('Daily sodium intake must be between 500 and 8,000 mg.');
  if (!Number.isFinite(input.weeklyExerciseMins) || input.weeklyExerciseMins < 0 || input.weeklyExerciseMins > 1200) errors.push('Weekly exercise must be between 0 and 1,200 minutes.');
  return errors;
}

export function assessHypertensionRisk(input: HypertensionInput): RiskAssessmentResult {
  const errors = validateHypertensionInput(input);
  if (errors.length > 0) throw new Error(errors.join(' '));

  const contributions: FeatureContribution[] = [
    { feature: 'Systolic BP', valueLabel: `${Math.round(input.systolicBp)} mmHg`, contribution: Number((((input.systolicBp - 122) / 14) * 0.72).toFixed(3)), direction: input.systolicBp >= 130 ? 'increases' : input.systolicBp <= 118 ? 'decreases' : 'neutral' },
    { feature: 'Diastolic BP', valueLabel: `${Math.round(input.diastolicBp)} mmHg`, contribution: Number((((input.diastolicBp - 78) / 10) * 0.45).toFixed(3)), direction: input.diastolicBp >= 80 ? 'increases' : input.diastolicBp <= 74 ? 'decreases' : 'neutral' },
    { feature: 'Daily Sodium', valueLabel: `${Math.round(input.dailySodiumMg)} mg`, contribution: Number((((input.dailySodiumMg - 2300) / 1000) * 0.34).toFixed(3)), direction: input.dailySodiumMg > 2400 ? 'increases' : input.dailySodiumMg < 1800 ? 'decreases' : 'neutral' },
    { feature: 'BMI', valueLabel: `${input.bmi.toFixed(1)} kg/m²`, contribution: Number((((input.bmi - 25) / 5) * 0.28).toFixed(3)), direction: input.bmi >= 27 ? 'increases' : input.bmi <= 23 ? 'decreases' : 'neutral' },
    { feature: 'Weekly Exercise', valueLabel: `${Math.round(input.weeklyExerciseMins)} min`, contribution: Number((((150 - input.weeklyExerciseMins) / 90) * 0.24).toFixed(3)), direction: input.weeklyExerciseMins < 120 ? 'increases' : input.weeklyExerciseMins >= 180 ? 'decreases' : 'neutral' },
    { feature: 'Age', valueLabel: `${Math.round(input.age)} yrs`, contribution: Number((((input.age - 45) / 15) * 0.28).toFixed(3)), direction: input.age > 50 ? 'increases' : input.age < 38 ? 'decreases' : 'neutral' },
    { feature: 'Family History', valueLabel: input.familyHistory ? 'Yes' : 'No', contribution: input.familyHistory ? 0.38 : -0.1, direction: input.familyHistory ? 'increases' : 'neutral' },
  ];

  const logOdds = contributions.reduce((acc, item) => acc + item.contribution, -0.85);
  const probabilityPercent = Number((sigmoid(logOdds) * 100).toFixed(1));
  const riskCategory = classifyRisk(probabilityPercent);
  const topFactor = [...contributions].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))[0];

  return {
    modelType: 'hypertension',
    modelLabel: 'Hypertension & Vascular Load Assessment',
    modelOrigin: 'Modeled on AHA/ACC & NHANES blood-pressure risk factors (illustrative educational weights)',
    probabilityPercent,
    riskCategory,
    disclaimer: 'Educational wellness estimate only — not a medical diagnosis.',
    summary: `Vascular load estimate is ${probabilityPercent}% (${riskCategory}). Key contributor: ${topFactor.feature}.`,
    guidance: [
      'Track resting blood pressure readings at home using a properly sized cuff after 5 minutes of quiet rest.',
      'Limiting sodium toward 1,500–2,300 mg/day and boosting potassium-rich produce supports vascular balance.',
    ],
    contributions,
  };
}

export function validateRespiratoryInput(input: RespiratoryInput): string[] {
  const errors: string[] = [];
  if (!Number.isFinite(input.age) || input.age < 18 || input.age > 100) errors.push('Age must be between 18 and 100 years.');
  if (!Number.isFinite(input.smokingPackYears) || input.smokingPackYears < 0 || input.smokingPackYears > 120) errors.push('Smoking pack-years must be between 0 and 120.');
  if (!Number.isFinite(input.restingSpO2) || input.restingSpO2 < 80 || input.restingSpO2 > 100) errors.push('Resting oxygen saturation (SpO₂) must be between 80% and 100%.');
  if (!Number.isFinite(input.dailyAirQualityIndex) || input.dailyAirQualityIndex < 0 || input.dailyAirQualityIndex > 500) errors.push('Air quality index (AQI) must be between 0 and 500.');
  if (!Number.isFinite(input.shortnessOfBreathScore) || input.shortnessOfBreathScore < 0 || input.shortnessOfBreathScore > 4) errors.push('Dyspnea grade (mMRC) must be between 0 and 4.');
  return errors;
}

export function assessRespiratoryRisk(input: RespiratoryInput): RiskAssessmentResult {
  const errors = validateRespiratoryInput(input);
  if (errors.length > 0) throw new Error(errors.join(' '));

  const contributions: FeatureContribution[] = [
    { feature: 'Smoking Pack-Years', valueLabel: `${input.smokingPackYears}`, contribution: Number(((input.smokingPackYears / 15) * 0.65 - 0.15).toFixed(3)), direction: input.smokingPackYears >= 5 ? 'increases' : input.smokingPackYears === 0 ? 'decreases' : 'neutral' },
    { feature: 'Resting SpO₂', valueLabel: `${input.restingSpO2}%`, contribution: Number((((97 - input.restingSpO2) / 3) * 0.68).toFixed(3)), direction: input.restingSpO2 <= 94 ? 'increases' : input.restingSpO2 >= 97 ? 'decreases' : 'neutral' },
    { feature: 'Dyspnea Grade (mMRC)', valueLabel: `Grade ${input.shortnessOfBreathScore}`, contribution: Number(((input.shortnessOfBreathScore - 0.7) * 0.55).toFixed(3)), direction: input.shortnessOfBreathScore >= 2 ? 'increases' : input.shortnessOfBreathScore === 0 ? 'decreases' : 'neutral' },
    { feature: 'Ambient Air Quality (AQI)', valueLabel: `${input.dailyAirQualityIndex}`, contribution: Number((((input.dailyAirQualityIndex - 55) / 60) * 0.25).toFixed(3)), direction: input.dailyAirQualityIndex > 100 ? 'increases' : input.dailyAirQualityIndex <= 50 ? 'decreases' : 'neutral' },
    { feature: 'Persistent Cough', valueLabel: input.persistentCough ? 'Yes' : 'No', contribution: input.persistentCough ? 0.58 : -0.14, direction: input.persistentCough ? 'increases' : 'decreases' },
    { feature: 'Age', valueLabel: `${Math.round(input.age)} yrs`, contribution: Number((((input.age - 46) / 16) * 0.22).toFixed(3)), direction: input.age > 55 ? 'increases' : 'neutral' },
  ];

  const logOdds = contributions.reduce((acc, item) => acc + item.contribution, -0.82);
  const probabilityPercent = Number((sigmoid(logOdds) * 100).toFixed(1));
  const riskCategory = classifyRisk(probabilityPercent);
  const topFactor = [...contributions].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))[0];

  return {
    modelType: 'respiratory_wellness',
    modelLabel: 'Respiratory Wellness Screening',
    modelOrigin: 'Structured after WHO/GOLD mMRC dyspnea and airway exposure guidelines (illustrative educational weights)',
    probabilityPercent,
    riskCategory,
    disclaimer: 'Educational wellness estimate only — seek urgent care for acute shortness of breath.',
    summary: `Respiratory risk estimate is ${probabilityPercent}% (${riskCategory}). Key factor: ${topFactor.feature}.`,
    guidance: [
      'Avoid tobacco smoke and monitor local AQI levels during outdoor aerobic exercise.',
      'Persistent cough, wheezing, or SpO₂ consistently under 95% warrants prompt clinician evaluation.',
    ],
    contributions,
  };
}

export function validateVitalityInput(input: VitalityInput): string[] {
  const errors: string[] = [];
  if (!Number.isFinite(input.age) || input.age < 18 || input.age > 100) errors.push('Age must be between 18 and 100 years.');
  if (!Number.isFinite(input.bmi) || input.bmi < 12 || input.bmi > 65) errors.push('BMI must be between 12 and 65 kg/m².');
  if (!Number.isFinite(input.waistHeightRatio) || input.waistHeightRatio < 0.3 || input.waistHeightRatio > 0.95) errors.push('Waist-to-height ratio must be between 0.30 and 0.95.');
  if (!Number.isFinite(input.sleepHours) || input.sleepHours < 2 || input.sleepHours > 14) errors.push('Average sleep must be between 2 and 14 hours.');
  if (!Number.isFinite(input.weeklyExerciseMins) || input.weeklyExerciseMins < 0 || input.weeklyExerciseMins > 1200) errors.push('Weekly exercise must be between 0 and 1,200 minutes.');
  if (!Number.isFinite(input.restingHeartRate) || input.restingHeartRate < 35 || input.restingHeartRate > 130) errors.push('Resting heart rate must be between 35 and 130 bpm.');
  if (!Number.isFinite(input.stressLevel) || input.stressLevel < 1 || input.stressLevel > 10) errors.push('Stress level must be between 1 and 10.');
  return errors;
}

export function assessVitalityRisk(input: VitalityInput): RiskAssessmentResult {
  const errors = validateVitalityInput(input);
  if (errors.length > 0) throw new Error(errors.join(' '));

  const sleepDeviation = Math.abs(input.sleepHours - 7.5);
  const contributions: FeatureContribution[] = [
    { feature: 'Waist-to-Height Ratio', valueLabel: input.waistHeightRatio.toFixed(2), contribution: Number((((input.waistHeightRatio - 0.5) / 0.08) * 0.52).toFixed(3)), direction: input.waistHeightRatio > 0.53 ? 'increases' : input.waistHeightRatio < 0.48 ? 'decreases' : 'neutral' },
    { feature: 'Weekly Exercise', valueLabel: `${Math.round(input.weeklyExerciseMins)} min`, contribution: Number((((150 - input.weeklyExerciseMins) / 80) * 0.45).toFixed(3)), direction: input.weeklyExerciseMins < 120 ? 'increases' : input.weeklyExerciseMins >= 180 ? 'decreases' : 'neutral' },
    { feature: 'Resting Heart Rate', valueLabel: `${Math.round(input.restingHeartRate)} bpm`, contribution: Number((((input.restingHeartRate - 68) / 12) * 0.36).toFixed(3)), direction: input.restingHeartRate > 76 ? 'increases' : input.restingHeartRate < 62 ? 'decreases' : 'neutral' },
    { feature: 'Sleep Balance', valueLabel: `${input.sleepHours.toFixed(1)} hrs`, contribution: Number((((sleepDeviation - 0.8) / 1.0) * 0.32).toFixed(3)), direction: sleepDeviation >= 1.5 ? 'increases' : sleepDeviation <= 0.7 ? 'decreases' : 'neutral' },
    { feature: 'Perceived Stress', valueLabel: `${input.stressLevel}/10`, contribution: Number((((input.stressLevel - 4.5) / 2.2) * 0.28).toFixed(3)), direction: input.stressLevel >= 7 ? 'increases' : input.stressLevel <= 3 ? 'decreases' : 'neutral' },
    { feature: 'BMI', valueLabel: `${input.bmi.toFixed(1)} kg/m²`, contribution: Number((((input.bmi - 24.5) / 5.5) * 0.26).toFixed(3)), direction: input.bmi >= 28 ? 'increases' : input.bmi <= 23.5 ? 'decreases' : 'neutral' },
  ];

  const logOdds = contributions.reduce((acc, item) => acc + item.contribution, -0.78);
  const probabilityPercent = Number((sigmoid(logOdds) * 100).toFixed(1));
  const riskCategory = classifyRisk(probabilityPercent);
  const topFactor = [...contributions].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))[0];

  return {
    modelType: 'vitality_index',
    modelLabel: 'Whole-Body Metabolic & Vitality Risk',
    modelOrigin: 'Composite preventive lifestyle rubric based on WHO physical activity, waist-to-height, and sleep guidance',
    probabilityPercent,
    riskCategory,
    disclaimer: 'Educational whole-body wellness estimate only — lower score indicates healthier baseline alignment.',
    summary: `Whole-body lifestyle strain estimate is ${probabilityPercent}% (${riskCategory}). Top lever: ${topFactor.feature}.`,
    guidance: [
      'Target 7–9 hours of consistent sleep and aim to keep waist circumference below half your height.',
      'Pair two weekly strength sessions with regular brisk walking or cycling to strengthen cardiovascular fitness.',
    ],
    contributions,
  };
}
