export type ClinicalAssessmentId =
  | 'cardiovascular_health'
  | 'heart_disease'
  | 'hypertension'
  | 'type2_diabetes'
  | 'obesity_metabolic'
  | 'stroke_risk'
  | 'respiratory_health'
  | 'kidney_health'
  | 'liver_health'
  | 'bone_health'
  | 'nutrition_quality'
  | 'physical_activity'
  | 'sleep_wellness';

export type AssessmentRiskBand = 'low' | 'moderate' | 'elevated';

export interface ContributingFactor {
  factor: string;
  detail: string;
  points: number;
  impact: 'increases' | 'decreases' | 'neutral';
}

export interface ClinicalAssessmentResult {
  assessmentId: ClinicalAssessmentId;
  title: string;
  category: string;
  score: number; // 0-100 risk/strain index (higher = greater attention needed)
  scoreLabel: string;
  riskBand: AssessmentRiskBand;
  methodology: string;
  summary: string;
  contributingFactors: ContributingFactor[];
  recommendations: string[];
  monitoringGuidance: string[];
  escalationAdvice: string;
  emergencyAlert?: string;
  disclaimer: string;
}

export interface AssessmentFieldDef {
  key: string;
  label: string;
  type: 'number' | 'boolean' | 'select';
  min?: number;
  max?: number;
  step?: number;
  defaultValue: number | boolean | string;
  options?: { value: string; label: string }[];
  unit?: string;
}

export interface AssessmentDefinition {
  id: ClinicalAssessmentId;
  title: string;
  shortTitle: string;
  category: string;
  description: string;
  methodologyLabel: string;
  fields: AssessmentFieldDef[];
}

export const CLINICAL_ASSESSMENT_DEFS: AssessmentDefinition[] = [
  {
    id: 'cardiovascular_health',
    title: 'Cardiovascular Health Check',
    shortTitle: 'Cardiovascular',
    category: 'Heart & Vascular',
    description: 'Holistic check of blood pressure, cholesterol, smoking status, activity, and family history.',
    methodologyLabel: 'Evidence-based clinical rule rubric (AHA Life’s Essential 8 inspired; non-ML)',
    fields: [
      { key: 'age', label: 'Age', type: 'number', min: 18, max: 100, defaultValue: 42, unit: 'yrs' },
      { key: 'systolicBp', label: 'Systolic BP', type: 'number', min: 80, max: 240, defaultValue: 122, unit: 'mmHg' },
      { key: 'totalCholesterol', label: 'Total Cholesterol', type: 'number', min: 100, max: 450, defaultValue: 190, unit: 'mg/dL' },
      { key: 'weeklyExerciseMins', label: 'Moderate Exercise', type: 'number', min: 0, max: 1000, defaultValue: 150, unit: 'min/wk' },
      { key: 'smoker', label: 'Current Tobacco Smoker', type: 'boolean', defaultValue: false },
      { key: 'familyHistory', label: 'Family History of Early Heart Disease', type: 'boolean', defaultValue: false },
    ],
  },
  {
    id: 'heart_disease',
    title: 'Heart Disease Risk Factors',
    shortTitle: 'Heart Disease',
    category: 'Heart & Vascular',
    description: 'Evaluates coronary risk contributors including BP, lipids, glucose, and exertional symptoms.',
    methodologyLabel: 'Transparent clinical factor-scoring calculator (non-ML educational tool)',
    fields: [
      { key: 'age', label: 'Age', type: 'number', min: 20, max: 100, defaultValue: 48, unit: 'yrs' },
      { key: 'systolicBp', label: 'Resting Systolic BP', type: 'number', min: 80, max: 240, defaultValue: 126, unit: 'mmHg' },
      { key: 'cholesterol', label: 'Total Cholesterol', type: 'number', min: 100, max: 500, defaultValue: 205, unit: 'mg/dL' },
      { key: 'highGlucose', label: 'Elevated Fasting Glucose (>120 mg/dL)', type: 'boolean', defaultValue: false },
      { key: 'exerciseAngina', label: 'Chest Discomfort During Exertion', type: 'boolean', defaultValue: false },
      { key: 'smoker', label: 'Tobacco Use', type: 'boolean', defaultValue: false },
    ],
  },
  {
    id: 'hypertension',
    title: 'Hypertension & Blood Pressure Staging',
    shortTitle: 'Hypertension',
    category: 'Heart & Vascular',
    description: 'Classifies resting blood pressure using AHA/ACC & ICMR staging alongside sodium and activity.',
    methodologyLabel: 'Rule-based blood pressure staging calculator (AHA/ACC & ICMR thresholds)',
    fields: [
      { key: 'systolicBp', label: 'Systolic BP (top number)', type: 'number', min: 75, max: 250, defaultValue: 122, unit: 'mmHg' },
      { key: 'diastolicBp', label: 'Diastolic BP (bottom number)', type: 'number', min: 45, max: 150, defaultValue: 78, unit: 'mmHg' },
      { key: 'dailySodiumMg', label: 'Estimated Daily Sodium', type: 'number', min: 400, max: 8000, defaultValue: 2100, unit: 'mg' },
      { key: 'weeklyExerciseMins', label: 'Weekly Exercise', type: 'number', min: 0, max: 1000, defaultValue: 130, unit: 'min/wk' },
      { key: 'familyHistory', label: 'Family History of Hypertension', type: 'boolean', defaultValue: false },
    ],
  },
  {
    id: 'type2_diabetes',
    title: 'Type 2 Diabetes Screening Rubric',
    shortTitle: 'Type 2 Diabetes',
    category: 'Metabolic',
    description: 'Estimates diabetes screening priority using age, BMI, waist size, glucose, and family history.',
    methodologyLabel: 'FINDRISC / ADA / IDRS-inspired rule-based screening rubric (non-ML)',
    fields: [
      { key: 'age', label: 'Age', type: 'number', min: 18, max: 100, defaultValue: 38, unit: 'yrs' },
      { key: 'bmi', label: 'BMI', type: 'number', min: 12, max: 65, step: 0.1, defaultValue: 24.5, unit: 'kg/m²' },
      { key: 'waistCm', label: 'Waist Circumference', type: 'number', min: 50, max: 180, defaultValue: 86, unit: 'cm' },
      { key: 'fastingGlucose', label: 'Fasting Glucose (if known)', type: 'number', min: 50, max: 350, defaultValue: 95, unit: 'mg/dL' },
      { key: 'familyHistory', label: 'Parent or Sibling with Diabetes', type: 'boolean', defaultValue: false },
      { key: 'sedentary', label: 'Mostly Sedentary (<90 min/wk activity)', type: 'boolean', defaultValue: false },
    ],
  },
  {
    id: 'obesity_metabolic',
    title: 'Obesity & Metabolic Health',
    shortTitle: 'Obesity & Metabolic',
    category: 'Metabolic',
    description: 'Calculates BMI & Waist-to-Height Ratio using both WHO global and Asian-Indian cutoffs.',
    methodologyLabel: 'Clinical anthropometric formula calculator (WHO & ICMR-NIN cutoffs)',
    fields: [
      { key: 'heightCm', label: 'Height', type: 'number', min: 100, max: 240, defaultValue: 170, unit: 'cm' },
      { key: 'weightKg', label: 'Weight', type: 'number', min: 25, max: 250, step: 0.1, defaultValue: 68, unit: 'kg' },
      { key: 'waistCm', label: 'Waist Circumference', type: 'number', min: 45, max: 180, defaultValue: 84, unit: 'cm' },
      { key: 'asianIndianCutoffs', label: 'Use Asian-Indian Thresholds (BMI ≥23 / ≥25)', type: 'boolean', defaultValue: true },
      { key: 'highTriglycerides', label: 'Known High Triglycerides or Low HDL', type: 'boolean', defaultValue: false },
    ],
  },
  {
    id: 'stroke_risk',
    title: 'Stroke Risk Factor Review',
    shortTitle: 'Stroke Risk',
    category: 'Heart & Vascular',
    description: 'Reviews key modifiable stroke contributors including BP, diabetes, smoking, and AFib.',
    methodologyLabel: 'Rule-based stroke prevention checklist (CDC/AHA risk factors; non-ML)',
    fields: [
      { key: 'age', label: 'Age', type: 'number', min: 18, max: 100, defaultValue: 46, unit: 'yrs' },
      { key: 'systolicBp', label: 'Systolic BP', type: 'number', min: 80, max: 240, defaultValue: 124, unit: 'mmHg' },
      { key: 'diabetes', label: 'Diagnosed Diabetes', type: 'boolean', defaultValue: false },
      { key: 'smoker', label: 'Current Smoker', type: 'boolean', defaultValue: false },
      { key: 'atrialFib', label: 'History of Irregular Heartbeat (AFib)', type: 'boolean', defaultValue: false },
      { key: 'priorStrokeOrTia', label: 'Prior Stroke or Mini-Stroke (TIA)', type: 'boolean', defaultValue: false },
    ],
  },
  {
    id: 'respiratory_health',
    title: 'Respiratory & Airway Wellness',
    shortTitle: 'Respiratory',
    category: 'Organ Systems',
    description: 'Screens airway exposure, oxygen saturation, smoking pack-years, and breathlessness.',
    methodologyLabel: 'WHO/GOLD mMRC symptom & exposure rubric (non-ML educational tool)',
    fields: [
      { key: 'restingSpO2', label: 'Resting SpO₂ (if measured)', type: 'number', min: 70, max: 100, defaultValue: 98, unit: '%' },
      { key: 'smokingPackYears', label: 'Smoking Pack-Years', type: 'number', min: 0, max: 120, step: 0.5, defaultValue: 0 },
      { key: 'aqi', label: 'Typical Local Air Quality Index (AQI)', type: 'number', min: 0, max: 500, defaultValue: 75 },
      { key: 'dyspneaGrade', label: 'Breathlessness Grade (mMRC 0–4)', type: 'number', min: 0, max: 4, defaultValue: 0 },
      { key: 'persistentCough', label: 'Persistent Cough (>3 weeks)', type: 'boolean', defaultValue: false },
    ],
  },
  {
    id: 'kidney_health',
    title: 'Kidney Health Risk Check',
    shortTitle: 'Kidney Health',
    category: 'Organ Systems',
    description: 'Evaluates hypertension, diabetes, NSAID use, hydration, and family history.',
    methodologyLabel: 'NIDDK preventive kidney risk rubric (non-ML educational tool)',
    fields: [
      { key: 'hypertension', label: 'Known High Blood Pressure', type: 'boolean', defaultValue: false },
      { key: 'diabetes', label: 'Known Diabetes', type: 'boolean', defaultValue: false },
      { key: 'frequentNsaids', label: 'Frequent NSAID Painkiller Use (≥3 days/wk)', type: 'boolean', defaultValue: false },
      { key: 'dailyWaterLiters', label: 'Daily Water Intake', type: 'number', min: 0.2, max: 8, step: 0.1, defaultValue: 2.2, unit: 'L' },
      { key: 'familyHistory', label: 'Family History of Kidney Disease', type: 'boolean', defaultValue: false },
      { key: 'swelling', label: 'Unexplained Ankle/Face Swelling or Foamy Urine', type: 'boolean', defaultValue: false },
    ],
  },
  {
    id: 'liver_health',
    title: 'Liver & Metabolic Load Check',
    shortTitle: 'Liver Health',
    category: 'Organ Systems',
    description: 'Reviews alcohol exposure, metabolic fatty-liver risk, medication load, and vaccination.',
    methodologyLabel: 'NIDDK liver wellness screening rubric (non-ML educational tool)',
    fields: [
      { key: 'weeklyAlcoholDrinks', label: 'Alcoholic Drinks per Week', type: 'number', min: 0, max: 80, defaultValue: 0 },
      { key: 'bmi', label: 'BMI', type: 'number', min: 12, max: 65, step: 0.1, defaultValue: 24.0, unit: 'kg/m²' },
      { key: 'diabetesOrHighLipids', label: 'Diabetes or High Triglycerides', type: 'boolean', defaultValue: false },
      { key: 'regularAcetaminophen', label: 'Frequent High-Dose Pain Reliever Use', type: 'boolean', defaultValue: false },
      { key: 'hepBVaccinated', label: 'Completed Hepatitis B Vaccination', type: 'boolean', defaultValue: true },
    ],
  },
  {
    id: 'bone_health',
    title: 'Bone Health & Osteoporosis Screen',
    shortTitle: 'Bone Health',
    category: 'Organ Systems',
    description: 'Assesses calcium, vitamin D, weight-bearing activity, age, and fracture risk factors.',
    methodologyLabel: 'NHS / osteoporosis prevention rule rubric (non-ML educational tool)',
    fields: [
      { key: 'age', label: 'Age', type: 'number', min: 18, max: 100, defaultValue: 40, unit: 'yrs' },
      { key: 'calciumServings', label: 'Daily Calcium-Rich Servings', type: 'number', min: 0, max: 10, defaultValue: 2 },
      { key: 'weightBearingDays', label: 'Weight-Bearing / Strength Days', type: 'number', min: 0, max: 7, defaultValue: 3, unit: 'days/wk' },
      { key: 'lowSunOrVitD', label: 'Limited Sunlight / Low Vitamin D', type: 'boolean', defaultValue: false },
      { key: 'priorFragilityFracture', label: 'Prior Low-Impact Fracture or Long-Term Steroids', type: 'boolean', defaultValue: false },
      { key: 'smoker', label: 'Current Smoker', type: 'boolean', defaultValue: false },
    ],
  },
  {
    id: 'nutrition_quality',
    title: 'Nutrition Quality Check',
    shortTitle: 'Nutrition',
    category: 'Lifestyle',
    description: 'Scores daily produce, fiber, protein balance, ultra-processed food, and hydration habits.',
    methodologyLabel: 'ICMR-NIN / Dietary Guidelines habit scoring rubric (non-ML)',
    fields: [
      { key: 'vegFruitServings', label: 'Fruits & Vegetables per Day', type: 'number', min: 0, max: 15, defaultValue: 4 },
      { key: 'ultraProcessedDays', label: 'Ultra-Processed / Fast Food Days', type: 'number', min: 0, max: 7, defaultValue: 1, unit: 'days/wk' },
      { key: 'sugaryDrinksPerWeek', label: 'Sugary Beverages per Week', type: 'number', min: 0, max: 35, defaultValue: 2 },
      { key: 'proteinEachMeal', label: 'Protein Source in Most Main Meals', type: 'boolean', defaultValue: true },
      { key: 'dailyWaterLiters', label: 'Daily Water Intake', type: 'number', min: 0.2, max: 8, step: 0.1, defaultValue: 2.3, unit: 'L' },
    ],
  },
  {
    id: 'physical_activity',
    title: 'Physical Activity Alignment',
    shortTitle: 'Physical Activity',
    category: 'Lifestyle',
    description: 'Compares weekly aerobic minutes, strength sessions, and sitting time to WHO targets.',
    methodologyLabel: 'WHO 2024 Global Physical Activity guideline calculator (non-ML)',
    fields: [
      { key: 'moderateMins', label: 'Moderate Aerobic Activity', type: 'number', min: 0, max: 1200, defaultValue: 150, unit: 'min/wk' },
      { key: 'vigorousMins', label: 'Vigorous Aerobic Activity', type: 'number', min: 0, max: 600, defaultValue: 0, unit: 'min/wk' },
      { key: 'strengthDays', label: 'Muscle-Strengthening Days', type: 'number', min: 0, max: 7, defaultValue: 2, unit: 'days/wk' },
      { key: 'sittingHours', label: 'Average Sitting Time per Day', type: 'number', min: 0, max: 20, defaultValue: 7, unit: 'hrs/day' },
    ],
  },
  {
    id: 'sleep_wellness',
    title: 'Sleep & General Wellness',
    shortTitle: 'Sleep & Wellness',
    category: 'Lifestyle',
    description: 'Evaluates sleep duration, sleep quality, perceived stress, and daytime energy.',
    methodologyLabel: 'CDC sleep & recovery educational scoring rubric (non-ML)',
    fields: [
      { key: 'sleepHours', label: 'Average Nightly Sleep', type: 'number', min: 2, max: 14, step: 0.5, defaultValue: 7.5, unit: 'hrs' },
      { key: 'stressLevel', label: 'Perceived Stress (1–10)', type: 'number', min: 1, max: 10, defaultValue: 4 },
      { key: 'loudSnoring', label: 'Loud Snoring or Gasping During Sleep', type: 'boolean', defaultValue: false },
      { key: 'daytimeFatigue', label: 'Frequent Daytime Fatigue', type: 'boolean', defaultValue: false },
      { key: 'lateCaffeine', label: 'Caffeine Within 6 hrs of Bedtime', type: 'boolean', defaultValue: false },
    ],
  },
];

function num(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function bool(val: unknown): boolean {
  return val === true || val === 'true';
}

function bandFromScore(score: number): AssessmentRiskBand {
  if (score < 30) return 'low';
  if (score < 60) return 'moderate';
  return 'elevated';
}

export function runClinicalAssessment(
  id: ClinicalAssessmentId,
  raw: Record<string, unknown>,
): ClinicalAssessmentResult {
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const factors: ContributingFactor[] = [];
  const add = (factor: string, detail: string, points: number, impact?: ContributingFactor['impact']) => {
    const resolved: ContributingFactor['impact'] =
      impact ?? (points > 0 ? 'increases' : points < 0 ? 'decreases' : 'neutral');
    factors.push({ factor, detail, points, impact: resolved });
  };
  const disclaimer =
    'Transparent rule-based educational assessment only — not an ML prediction and not a medical diagnosis.';

  switch (id) {
    case 'cardiovascular_health': {
      const age = num(raw.age, 42, 18, 100);
      const sbp = num(raw.systolicBp, 122, 80, 240);
      const chol = num(raw.totalCholesterol, 190, 100, 450);
      const mins = num(raw.weeklyExerciseMins, 150, 0, 1000);
      const smoker = bool(raw.smoker);
      const fh = bool(raw.familyHistory);

      add('Age', `${age} yrs`, age >= 60 ? 18 : age >= 45 ? 10 : 2, age >= 45 ? 'increases' : 'neutral');
      add('Systolic Blood Pressure', `${sbp} mmHg`, sbp >= 140 ? 24 : sbp >= 130 ? 14 : sbp >= 120 ? 6 : 0);
      add('Total Cholesterol', `${chol} mg/dL`, chol >= 240 ? 18 : chol >= 200 ? 10 : 0);
      add('Weekly Exercise', `${mins} min/wk`, mins < 60 ? 15 : mins < 150 ? 7 : -6);
      add('Tobacco Use', smoker ? 'Current smoker' : 'Non-smoker', smoker ? 22 : 0);
      add('Family History', fh ? 'Early CVD reported' : 'None reported', fh ? 10 : 0);

      const score = clamp(factors.reduce((s, f) => s + f.points, 8));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Cardiovascular Health Check',
        category: 'Heart & Vascular',
        score,
        scoreLabel: `${score} / 100 risk index`,
        riskBand,
        methodology: 'Rule-based AHA Life’s Essential 8-inspired factor rubric (non-ML).',
        summary: `Cardiovascular factor index is ${score}/100 (${riskBand} attention band).`,
        contributingFactors: factors,
        recommendations: [
          'Target 150+ minutes/week of moderate aerobic movement and two strength sessions.',
          'Favor fiber-rich whole grains, pulses, vegetables, nuts, and unsaturated oils while keeping salt modest.',
          smoker ? 'Ask a clinician about evidence-based tobacco cessation support.' : 'Continue staying tobacco-free.',
        ],
        monitoringGuidance: [
          'Check resting blood pressure at least annually (more often if ≥120/80 mmHg).',
          'Discuss routine fasting lipid panels and blood glucose screening with your physician.',
        ],
        escalationAdvice: 'Schedule a non-urgent clinician visit if readings stay elevated or you have multiple risk factors.',
        emergencyAlert:
          sbp >= 180 ? 'Systolic BP ≥180 mmHg is a severe elevation — seek urgent medical evaluation immediately (India: call 112 if accompanied by chest pain, shortness of breath, or neurological symptoms).' : undefined,
        disclaimer,
      };
    }

    case 'heart_disease': {
      const age = num(raw.age, 48, 20, 100);
      const sbp = num(raw.systolicBp, 126, 80, 240);
      const chol = num(raw.cholesterol, 205, 100, 500);
      const highGlu = bool(raw.highGlucose);
      const angina = bool(raw.exerciseAngina);
      const smoker = bool(raw.smoker);

      add('Age', `${age} yrs`, age >= 65 ? 20 : age >= 50 ? 12 : 4, age >= 50 ? 'increases' : 'neutral');
      add('Resting Systolic BP', `${sbp} mmHg`, sbp >= 140 ? 20 : sbp >= 130 ? 12 : 2);
      add('Total Cholesterol', `${chol} mg/dL`, chol >= 240 ? 18 : chol >= 200 ? 9 : 0);
      add('Fasting Glucose', highGlu ? 'Elevated (>120 mg/dL)' : 'Within typical range', highGlu ? 14 : 0);
      add('Exertional Chest Discomfort', angina ? 'Reported' : 'None reported', angina ? 28 : 0);
      add('Tobacco Use', smoker ? 'Yes' : 'No', smoker ? 18 : 0);

      const score = clamp(factors.reduce((s, f) => s + f.points, 4));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Heart Disease Risk Factors',
        category: 'Heart & Vascular',
        score,
        scoreLabel: `${score} / 100 factor score`,
        riskBand,
        methodology: 'Transparent rule-based coronary risk factor rubric (non-ML).',
        summary: `Coronary risk factor score is ${score}/100 (${riskBand} band).`,
        contributingFactors: factors,
        recommendations: [
          'Discuss full lipid fractions (LDL, HDL, triglycerides) and HbA1c with a doctor.',
          'Prioritize regular brisk walking, stress management, and heart-healthy dietary fats.',
        ],
        monitoringGuidance: [
          'Track resting BP monthly if elevated and review results during annual preventive visits.',
          'Note any new fatigue, palpitations, or reduced exercise tolerance.',
        ],
        escalationAdvice: angina
          ? 'Exertional chest discomfort requires prompt clinical evaluation with a physician/cardiologist.'
          : 'Review elevated risk factors during your next primary care appointment.',
        emergencyAlert: angina
          ? 'If chest pain/discomfort occurs at rest, feels crushing, or spreads to arm/jaw/back, call emergency services immediately (India: 112).'
          : sbp >= 180
            ? 'Severe BP elevation (≥180 mmHg) requires urgent evaluation.'
            : undefined,
        disclaimer,
      };
    }

    case 'hypertension': {
      const sbp = num(raw.systolicBp, 122, 75, 250);
      const dbp = num(raw.diastolicBp, 78, 45, 150);
      const sodium = num(raw.dailySodiumMg, 2100, 400, 8000);
      const mins = num(raw.weeklyExerciseMins, 130, 0, 1000);
      const fh = bool(raw.familyHistory);

      let stage = 'Normal (<120/80 mmHg)';
      let bpPts = 0;
      if (sbp >= 180 || dbp >= 120) {
        stage = 'Hypertensive Crisis Range (≥180/120)';
        bpPts = 85;
      } else if (sbp >= 140 || dbp >= 90) {
        stage = 'Stage 2 Hypertension Range (≥140/90)';
        bpPts = 58;
      } else if (sbp >= 130 || dbp >= 80) {
        stage = 'Stage 1 Elevated Range (130–139 / 80–89)';
        bpPts = 36;
      } else if (sbp >= 120) {
        stage = 'Elevated Range (120–129 / <80)';
        bpPts = 18;
      }

      add('Blood Pressure Category', `${sbp}/${dbp} mmHg · ${stage}`, bpPts);
      add('Daily Sodium Intake', `${sodium} mg/day`, sodium > 3000 ? 15 : sodium > 2300 ? 8 : -3);
      add('Weekly Exercise', `${mins} min/wk`, mins < 90 ? 10 : mins >= 150 ? -5 : 3);
      add('Family History', fh ? 'Yes' : 'No', fh ? 8 : 0);

      const score = clamp(factors.reduce((s, f) => s + f.points, 0));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Hypertension & Blood Pressure Staging',
        category: 'Heart & Vascular',
        score,
        scoreLabel: `${sbp}/${dbp} mmHg · ${score}/100`,
        riskBand,
        methodology: 'AHA/ACC & ICMR blood pressure staging calculator (non-ML rule-based).',
        summary: `Entered reading (${sbp}/${dbp} mmHg) falls in: ${stage}.`,
        contributingFactors: factors,
        recommendations: [
          'Keep daily sodium under 2,000–2,300 mg by reducing pickles, packaged snacks, and excess added salt.',
          'Include potassium-rich whole foods (spinach, bananas, dals) unless restricted for kidney disease.',
          'Maintain consistent sleep and regular aerobic movement.',
        ],
        monitoringGuidance: [
          'Take seated resting readings morning and evening for 7 days after 5 minutes of quiet rest.',
          'Bring your home BP log to your clinician rather than relying on a single measurement.',
        ],
        escalationAdvice: 'Repeat persistently elevated readings (≥130/80 mmHg) and consult a clinician for formal assessment.',
        emergencyAlert:
          sbp >= 180 || dbp >= 120
            ? 'Emergency range blood pressure (≥180/120 mmHg): re-check after 5 minutes and seek urgent medical care immediately (India: call 112 if symptomatic).'
            : undefined,
        disclaimer,
      };
    }

    case 'type2_diabetes': {
      const age = num(raw.age, 38, 18, 100);
      const bmi = num(raw.bmi, 24.5, 12, 65);
      const waist = num(raw.waistCm, 86, 50, 180);
      const glucose = num(raw.fastingGlucose, 95, 50, 350);
      const fh = bool(raw.familyHistory);
      const sed = bool(raw.sedentary);

      add('Age', `${age} yrs`, age >= 55 ? 16 : age >= 40 ? 9 : 2, age >= 40 ? 'increases' : 'neutral');
      add('Body Mass Index', `${bmi.toFixed(1)} kg/m²`, bmi >= 27.5 ? 18 : bmi >= 23 ? 10 : 0);
      add('Waist Circumference', `${waist} cm`, waist >= 100 ? 18 : waist >= 88 ? 10 : 0);
      add('Fasting Glucose', `${glucose} mg/dL`, glucose >= 126 ? 34 : glucose >= 100 ? 18 : 0);
      add('Family History', fh ? 'First-degree relative' : 'None reported', fh ? 14 : 0);
      add('Activity Level', sed ? 'Sedentary' : 'Active', sed ? 10 : -4);

      const score = clamp(factors.reduce((s, f) => s + f.points, 0));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Type 2 Diabetes Screening Rubric',
        category: 'Metabolic',
        score,
        scoreLabel: `${score} / 100 screening score`,
        riskBand,
        methodology: 'FINDRISC / ADA / IDRS-inspired screening rubric (non-ML rule-based).',
        summary: `Diabetes screening priority score is ${score}/100 (${riskBand} band).`,
        contributingFactors: factors,
        recommendations: [
          'Pair intact whole grains or millets with protein and vegetables to steady post-meal glucose.',
          'Walk briskly for 15–20 minutes after main meals where comfortable.',
          'Reduce sugary beverages and refined flour snacks.',
        ],
        monitoringGuidance: [
          'Confirm screening with laboratory fasting plasma glucose or HbA1c through your clinician.',
          'Recheck every 1–3 years depending on baseline lab values and risk factors.',
        ],
        escalationAdvice:
          glucose >= 126
            ? 'A fasting glucose ≥126 mg/dL should be verified promptly with a doctor using repeat lab testing / HbA1c.'
            : 'Discuss routine preventive HbA1c screening with your primary clinician.',
        emergencyAlert:
          glucose >= 300 || glucose < 55
            ? 'Extreme blood glucose level entered — seek urgent medical attention right away (India: call 112 if confused, vomiting, or drowsy).'
            : undefined,
        disclaimer,
      };
    }

    case 'obesity_metabolic': {
      const h = num(raw.heightCm, 170, 100, 240);
      const w = num(raw.weightKg, 68, 25, 250);
      const waist = num(raw.waistCm, 84, 45, 180);
      const asian = bool(raw.asianIndianCutoffs);
      const lipids = bool(raw.highTriglycerides);

      const bmi = Number((w / ((h / 100) * (h / 100))).toFixed(1));
      const whtr = Number((waist / h).toFixed(2));
      const overweightCut = asian ? 23 : 25;
      const obeseCut = asian ? 25 : 30;

      let bmiLabel = 'Healthy range';
      let bmiPts = 6;
      if (bmi >= obeseCut + 5) {
        bmiLabel = 'Higher obesity range';
        bmiPts = 52;
      } else if (bmi >= obeseCut) {
        bmiLabel = asian ? 'Obesity range (Asian-Indian ≥25)' : 'Obesity range (≥30)';
        bmiPts = 38;
      } else if (bmi >= overweightCut) {
        bmiLabel = asian ? 'Overweight range (Asian-Indian ≥23)' : 'Overweight range (≥25)';
        bmiPts = 22;
      } else if (bmi < 18.5) {
        bmiLabel = 'Underweight range (<18.5)';
        bmiPts = 18;
      }

      add('Calculated BMI', `${bmi} kg/m² · ${bmiLabel}`, bmiPts, bmi >= overweightCut || bmi < 18.5 ? 'increases' : 'decreases');
      add('Waist-to-Height Ratio', `${whtr} (target <0.50)`, whtr >= 0.6 ? 28 : whtr >= 0.5 ? 16 : -4);
      add('Lipid / Metabolic History', lipids ? 'High triglycerides / low HDL' : 'None reported', lipids ? 16 : 0);

      const score = clamp(factors.reduce((s, f) => s + f.points, 0));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Obesity & Metabolic Health',
        category: 'Metabolic',
        score,
        scoreLabel: `BMI ${bmi} · WHtR ${whtr}`,
        riskBand,
        methodology: `Clinical anthropometric formulas using ${asian ? 'Asian-Indian (ICMR-NIN)' : 'WHO global'} cutoffs (non-ML).`,
        summary: `BMI is ${bmi} kg/m² (${bmiLabel}) with waist-to-height ratio ${whtr}.`,
        contributingFactors: factors,
        recommendations: [
          'Aim for steady, sustainable nutrition and movement habits rather than crash diets.',
          'Build balanced plates with protein, high-fiber vegetables, and modest portion sizes.',
          'Prioritize 7–9 hours of sleep, which directly regulates appetite hormones.',
        ],
        monitoringGuidance: [
          'Track waist circumference monthly alongside energy, sleep, and fitness improvements.',
          'Review blood pressure, HbA1c, lipid panel, and thyroid function with a doctor if gaining weight unintentionally.',
        ],
        escalationAdvice: 'Consider a supervised nutrition and medical weight-management review if BMI/waist are elevated or accompanied by fatigue or snoring.',
        disclaimer,
      };
    }

    case 'stroke_risk': {
      const age = num(raw.age, 46, 18, 100);
      const sbp = num(raw.systolicBp, 124, 80, 240);
      const dm = bool(raw.diabetes);
      const smoker = bool(raw.smoker);
      const afib = bool(raw.atrialFib);
      const prior = bool(raw.priorStrokeOrTia);

      add('Age', `${age} yrs`, age >= 65 ? 20 : age >= 55 ? 12 : 2, age >= 55 ? 'increases' : 'neutral');
      add('Systolic BP', `${sbp} mmHg`, sbp >= 140 ? 22 : sbp >= 130 ? 12 : 0);
      add('Diabetes', dm ? 'Present' : 'Not reported', dm ? 14 : 0);
      add('Tobacco Smoking', smoker ? 'Current smoker' : 'Non-smoker', smoker ? 18 : 0);
      add('Atrial Fibrillation', afib ? 'Reported' : 'None reported', afib ? 22 : 0);
      add('Prior Stroke / TIA', prior ? 'Reported' : 'None reported', prior ? 30 : 0);

      const score = clamp(factors.reduce((s, f) => s + f.points, 0));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Stroke Risk Factor Review',
        category: 'Heart & Vascular',
        score,
        scoreLabel: `${score} / 100 risk factor score`,
        riskBand,
        methodology: 'CDC / AHA modifiable stroke risk factor checklist (non-ML rule-based).',
        summary: `Stroke risk factor score is ${score}/100 (${riskBand} band).`,
        contributingFactors: factors,
        recommendations: [
          'Blood pressure control is the single strongest modifiable factor for stroke prevention.',
          'Stay smoke-free and manage blood sugar, cholesterol, and regular aerobic activity.',
        ],
        monitoringGuidance: [
          'Learn the FAST warning signs: Face drooping, Arm weakness, Speech difficulty, Time to call emergency services.',
        ],
        escalationAdvice: prior || afib
          ? 'Prior TIA/stroke or irregular heartbeat requires ongoing physician/neurology/cardiology follow-up.'
          : 'Discuss preventive blood pressure and lipid checks with your primary care clinician.',
        emergencyAlert:
          'Sudden face droop, arm weakness, confusion, vision loss, or slurred speech is a medical emergency — call 112 (India) or local emergency services immediately.',
        disclaimer,
      };
    }

    case 'respiratory_health': {
      const spo2 = num(raw.restingSpO2, 98, 70, 100);
      const packYears = num(raw.smokingPackYears, 0, 0, 120);
      const aqi = num(raw.aqi, 75, 0, 500);
      const mmrc = num(raw.dyspneaGrade, 0, 0, 4);
      const cough = bool(raw.persistentCough);

      add('Resting SpO₂', `${spo2}%`, spo2 < 92 ? 55 : spo2 <= 94 ? 26 : 0);
      add('Smoking Pack-Years', `${packYears}`, packYears >= 15 ? 26 : packYears >= 5 ? 14 : 0);
      add('Local Air Quality (AQI)', `${aqi}`, aqi > 200 ? 18 : aqi > 100 ? 9 : 0);
      add('mMRC Dyspnea Grade', `Grade ${mmrc}`, mmrc * 11);
      add('Persistent Cough', cough ? 'Present (>3 weeks)' : 'No', cough ? 16 : 0);

      const score = clamp(factors.reduce((s, f) => s + f.points, 0));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Respiratory & Airway Wellness',
        category: 'Organ Systems',
        score,
        scoreLabel: `${score} / 100 airway strain`,
        riskBand,
        methodology: 'WHO / GOLD mMRC symptom & exposure rubric (non-ML rule-based).',
        summary: `Respiratory wellness strain index is ${score}/100 (${riskBand} band).`,
        contributingFactors: factors,
        recommendations: [
          'Avoid tobacco smoke and limit strenuous outdoor workouts when AQI exceeds 150.',
          'Consider indoor ventilation/air filtration during high-pollution seasons.',
        ],
        monitoringGuidance: [
          'See a clinician if cough lasts more than 3 weeks or breathing becomes progressively harder.',
        ],
        escalationAdvice: 'Persistent cough, wheezing, or SpO₂ consistently ≤94% warrants prompt physician evaluation.',
        emergencyAlert:
          spo2 < 92
            ? 'Resting SpO₂ below 92% can indicate dangerously low oxygen — seek emergency medical care immediately (India: call 112).'
            : undefined,
        disclaimer,
      };
    }

    case 'kidney_health': {
      const htn = bool(raw.hypertension);
      const dm = bool(raw.diabetes);
      const nsaids = bool(raw.frequentNsaids);
      const water = num(raw.dailyWaterLiters, 2.2, 0.2, 8);
      const fh = bool(raw.familyHistory);
      const swelling = bool(raw.swelling);

      add('High Blood Pressure', htn ? 'Reported' : 'No', htn ? 22 : 0);
      add('Diabetes', dm ? 'Reported' : 'No', dm ? 24 : 0);
      add('Frequent NSAID Use', nsaids ? '≥3 days/week' : 'Infrequent/none', nsaids ? 20 : 0);
      add('Daily Hydration', `${water.toFixed(1)} L/day`, water < 1.3 ? 12 : -3);
      add('Family History', fh ? 'Yes' : 'No', fh ? 14 : 0);
      add('Swelling / Foamy Urine', swelling ? 'Reported' : 'No', swelling ? 26 : 0);

      const score = clamp(factors.reduce((s, f) => s + f.points, 0));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Kidney Health Risk Check',
        category: 'Organ Systems',
        score,
        scoreLabel: `${score} / 100 renal risk score`,
        riskBand,
        methodology: 'NIDDK preventive kidney health rubric (non-ML rule-based).',
        summary: `Kidney risk screening score is ${score}/100 (${riskBand} band).`,
        contributingFactors: factors,
        recommendations: [
          'Keep blood pressure and blood glucose well managed to protect kidney filtration.',
          'Avoid frequent unmonitored NSAID painkillers (such as ibuprofen or diclofenac).',
          'Stay steadily hydrated unless your doctor has advised fluid restriction.',
        ],
        monitoringGuidance: [
          'Ask your doctor about annual eGFR (creatinine) and urine albumin tests if you have diabetes or hypertension.',
        ],
        escalationAdvice: swelling
          ? 'Unexplained swelling or persistent foamy urine should be evaluated promptly with lab tests.'
          : 'Routine renal labs are worthwhile if multiple risk factors apply.',
        disclaimer,
      };
    }

    case 'liver_health': {
      const drinks = num(raw.weeklyAlcoholDrinks, 0, 0, 80);
      const bmi = num(raw.bmi, 24, 12, 65);
      const met = bool(raw.diabetesOrHighLipids);
      const meds = bool(raw.regularAcetaminophen);
      const vax = bool(raw.hepBVaccinated);

      add('Weekly Alcohol', `${drinks} drinks/wk`, drinks >= 14 ? 32 : drinks >= 7 ? 16 : 0);
      add('BMI (Metabolic Load)', `${bmi.toFixed(1)} kg/m²`, bmi >= 27.5 ? 22 : bmi >= 23 ? 10 : 0);
      add('Diabetes / High Triglycerides', met ? 'Yes' : 'No', met ? 20 : 0);
      add('Pain-Reliever Load', meds ? 'Frequent high-dose use' : 'Low / none', meds ? 22 : 0);
      add('Hepatitis B Vaccination', vax ? 'Completed' : 'Incomplete / unknown', vax ? -4 : 10);

      const score = clamp(factors.reduce((s, f) => s + f.points, 0));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Liver & Metabolic Load Check',
        category: 'Organ Systems',
        score,
        scoreLabel: `${score} / 100 liver strain`,
        riskBand,
        methodology: 'NIDDK liver wellness & metabolic fatty-liver rubric (non-ML rule-based).',
        summary: `Liver wellness load score is ${score}/100 (${riskBand} band).`,
        contributingFactors: factors,
        recommendations: [
          'Limit alcohol intake and avoid combining alcohol with acetaminophen/paracetamol.',
          'Regular movement and whole-food nutrition are first-line support against metabolic fatty liver.',
          !vax ? 'Ask your physician about Hepatitis B vaccination screening.' : 'Keep routine vaccination records updated.',
        ],
        monitoringGuidance: [
          'Discuss liver function tests (ALT/AST) during preventive visits if metabolic or alcohol risk applies.',
        ],
        escalationAdvice: 'Yellowing of eyes/skin (jaundice), dark urine, or persistent upper-right abdominal pain warrants prompt medical review.',
        disclaimer,
      };
    }

    case 'bone_health': {
      const age = num(raw.age, 40, 18, 100);
      const calcium = num(raw.calciumServings, 2, 0, 10);
      const wbDays = num(raw.weightBearingDays, 3, 0, 7);
      const lowVitD = bool(raw.lowSunOrVitD);
      const fracture = bool(raw.priorFragilityFracture);
      const smoker = bool(raw.smoker);

      add('Age', `${age} yrs`, age >= 65 ? 20 : age >= 50 ? 11 : 2, age >= 50 ? 'increases' : 'neutral');
      add('Calcium Servings/Day', `${calcium}`, calcium < 2 ? 16 : -3);
      add('Weight-Bearing Exercise', `${wbDays} days/wk`, wbDays < 2 ? 15 : -5);
      add('Vitamin D / Sunlight', lowVitD ? 'Low exposure' : 'Adequate', lowVitD ? 14 : 0);
      add('Prior Fracture / Steroids', fracture ? 'Reported' : 'None reported', fracture ? 28 : 0);
      add('Tobacco Use', smoker ? 'Current smoker' : 'Non-smoker', smoker ? 12 : 0);

      const score = clamp(factors.reduce((s, f) => s + f.points, 0));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Bone Health & Osteoporosis Screen',
        category: 'Organ Systems',
        score,
        scoreLabel: `${score} / 100 bone risk score`,
        riskBand,
        methodology: 'NHS / osteoporosis prevention rule rubric (non-ML rule-based).',
        summary: `Bone health risk factor score is ${score}/100 (${riskBand} band).`,
        contributingFactors: factors,
        recommendations: [
          'Include dietary calcium sources (curd, milk, ragi, sesame, leafy greens) daily.',
          'Add 2–3 days/week of safe weight-bearing and resistance activity.',
          'Avoid high-dose vitamin D supplements unless guided by blood testing.',
        ],
        monitoringGuidance: [
          'Ask your doctor about 25-OH Vitamin D testing or DEXA bone-density screening where age/history warrants.',
        ],
        escalationAdvice: fracture
          ? 'A history of low-impact fracture or long-term steroid use warrants physician evaluation for bone-density screening.'
          : 'Review bone health during periodic preventive checkups, especially after age 50.',
        disclaimer,
      };
    }

    case 'nutrition_quality': {
      const veg = num(raw.vegFruitServings, 4, 0, 15);
      const upf = num(raw.ultraProcessedDays, 1, 0, 7);
      const sugarDrinks = num(raw.sugaryDrinksPerWeek, 2, 0, 35);
      const protein = bool(raw.proteinEachMeal);
      const water = num(raw.dailyWaterLiters, 2.3, 0.2, 8);

      add('Fruits & Vegetables', `${veg} servings/day`, veg < 3 ? 24 : veg >= 5 ? -8 : 8);
      add('Ultra-Processed Foods', `${upf} days/wk`, upf >= 4 ? 26 : upf >= 2 ? 12 : -4);
      add('Sugary Beverages', `${sugarDrinks}/wk`, sugarDrinks >= 7 ? 20 : sugarDrinks >= 3 ? 10 : 0);
      add('Protein Balance', protein ? 'Included in most meals' : 'Often missing', protein ? -6 : 16);
      add('Hydration', `${water.toFixed(1)} L/day`, water < 1.5 ? 14 : -3);

      const score = clamp(factors.reduce((s, f) => s + f.points, 12));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Nutrition Quality Check',
        category: 'Lifestyle',
        score,
        scoreLabel: `${score} / 100 dietary gap`,
        riskBand,
        methodology: 'ICMR-NIN / Dietary Guidelines habit scoring rubric (non-ML rule-based).',
        summary: `Dietary gap score is ${score}/100 (${riskBand === 'low' ? 'strong alignment' : riskBand === 'moderate' ? 'room to improve' : 'needs attention'}).`,
        contributingFactors: factors,
        recommendations: [
          'Aim for 5 servings of colorful vegetables and whole fruits daily.',
          'Swap sugary drinks for water, unsweetened buttermilk (chaas), or herbal infusions.',
          'Include a protein source (dal, sprouts, paneer, eggs, fish, or curd) at every main meal.',
        ],
        monitoringGuidance: [
          'Use the Nutrition Planner module to build a balanced Indian, South Indian, or North Indian weekly plan.',
        ],
        escalationAdvice: 'Consult a registered dietitian for therapeutic nutrition if managing kidney disease, diabetes, or food allergies.',
        disclaimer,
      };
    }

    case 'physical_activity': {
      const mod = num(raw.moderateMins, 150, 0, 1200);
      const vig = num(raw.vigorousMins, 0, 0, 600);
      const str = num(raw.strengthDays, 2, 0, 7);
      const sit = num(raw.sittingHours, 7, 0, 20);
      const equiv = mod + vig * 2;

      add('Weekly Aerobic Equivalent', `${equiv} min/wk (target ≥150)`, equiv < 60 ? 38 : equiv < 150 ? 20 : -8);
      add('Strength Training', `${str} days/wk (target ≥2)`, str === 0 ? 24 : str === 1 ? 12 : -5);
      add('Daily Sitting Time', `${sit} hrs/day`, sit >= 10 ? 24 : sit >= 8 ? 14 : 0);

      const score = clamp(factors.reduce((s, f) => s + f.points, 8));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Physical Activity Alignment',
        category: 'Lifestyle',
        score,
        scoreLabel: `${equiv} equiv min/wk`,
        riskBand,
        methodology: 'WHO 2024 Global Physical Activity guideline calculator (non-ML).',
        summary: `Weekly activity equivalent is ${equiv} min/wk with ${str} strength day(s).`,
        contributingFactors: factors,
        recommendations: [
          'Build gradually toward 150–300 min/wk of brisk walking, cycling, or swimming.',
          'Add 2 non-consecutive days of joint-safe strength exercises.',
          'Stand and stretch for 2–3 minutes every 45–60 minutes of desk sitting.',
        ],
        monitoringGuidance: [
          'Increase volume by no more than ~10% per week to avoid overuse injuries.',
        ],
        escalationAdvice: 'Obtain medical clearance before starting vigorous exercise if you have heart disease, dizziness, or uncontrolled BP.',
        disclaimer,
      };
    }

    case 'sleep_wellness': {
      const hrs = num(raw.sleepHours, 7.5, 2, 14);
      const stress = num(raw.stressLevel, 4, 1, 10);
      const snoring = bool(raw.loudSnoring);
      const fatigue = bool(raw.daytimeFatigue);
      const caf = bool(raw.lateCaffeine);

      const sleepGap = hrs < 6 ? 28 : hrs < 7 || hrs > 9.5 ? 14 : -4;
      add('Nightly Sleep Duration', `${hrs.toFixed(1)} hrs (target 7–9)`, sleepGap);
      add('Perceived Stress', `${stress}/10`, stress >= 8 ? 26 : stress >= 6 ? 14 : 0);
      add('Snoring / Gasping', snoring ? 'Reported' : 'None reported', snoring ? 24 : 0);
      add('Daytime Fatigue', fatigue ? 'Frequent' : 'Occasional / rare', fatigue ? 16 : 0);
      add('Late Caffeine', caf ? 'Within 6 hrs of bed' : 'Avoided late', caf ? 10 : 0);

      const score = clamp(factors.reduce((s, f) => s + f.points, 6));
      const riskBand = bandFromScore(score);
      return {
        assessmentId: id,
        title: 'Sleep & General Wellness',
        category: 'Lifestyle',
        score,
        scoreLabel: `${score} / 100 recovery strain`,
        riskBand,
        methodology: 'CDC sleep & circadian recovery rubric (non-ML rule-based).',
        summary: `Sleep and recovery strain score is ${score}/100 (${riskBand} band).`,
        contributingFactors: factors,
        recommendations: [
          'Keep consistent wake and sleep times even on weekends.',
          'Dim screens 45 minutes before bed and stop caffeine 6–8 hours prior.',
          'Use brief breathing or gentle walking breaks to decompress chronic stress.',
        ],
        monitoringGuidance: [
          'Track sleep consistency and morning alertness over 2 weeks before making adjustments.',
        ],
        escalationAdvice:
          snoring && fatigue
            ? 'Loud snoring with daytime fatigue can suggest sleep apnea — discuss evaluation with a physician.'
            : 'Talk with a clinician if insomnia or exhaustion persists beyond 4 weeks.',
        disclaimer,
      };
    }
  }
}
