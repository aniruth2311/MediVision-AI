export type ScreeningCountry = 'IN' | 'US' | 'UK' | 'GLOBAL';
export type ScreeningSex = 'female' | 'male' | 'intersex_or_other' | 'unspecified';
export type SmokingStatus = 'never' | 'former' | 'current';

export interface PreventivePlanInput {
  age: number;
  sex: ScreeningSex;
  country: ScreeningCountry;
  existingConditions?: string;
  familyHistory?: string;
  smokingStatus: SmokingStatus;
  packYears?: number;
  previousScreenings?: string;
  riskFactors?: string;
}

export interface ScreeningRecommendation {
  id: string;
  service: string;
  category:
    | 'Routine & Vitals'
    | 'Metabolic & Heart'
    | 'Cancer Screening'
    | 'Sensory & Dental'
    | 'Bone Health'
    | 'Vaccination Review'
    | 'Life-Stage Care';
  relevance: string;
  eligibilityStatus: 'recommended_to_discuss' | 'needs_more_info' | 'conditional';
  eligibilityCriteria: string;
  suggestedTiming: string;
  limitations: string;
  whenToConsultDoctor: string;
  source: string;
  sourceUrl: string;
  guidelineDate: string;
}

export interface GeneratedPreventivePlan {
  title: string;
  country: ScreeningCountry;
  countryLabel: string;
  age: number;
  sex: ScreeningSex;
  summary: string;
  insufficientInfoWarnings: string[];
  recommendations: ScreeningRecommendation[];
  measurementsToMonitor: string[];
  vaccinationTopics: string[];
  lifestyleSuggestions: string[];
  nutritionAndActivityGuidance: string[];
  questionsForDoctor: string[];
  medicalEscalation: string[];
  disclaimer: string;
  generatedAt: string;
}

interface SourceRef {
  label: string;
  url: string;
  date: string;
}

function getCountryLabel(country: ScreeningCountry): string {
  switch (country) {
    case 'IN':
      return 'India (MoHFW / ICMR / WHO)';
    case 'US':
      return 'United States (USPSTF / CDC)';
    case 'UK':
      return 'United Kingdom (NHS / UKNSC)';
    default:
      return 'Global Reference (WHO / CDC)';
  }
}

function pickSource(country: ScreeningCountry, map: Record<ScreeningCountry, SourceRef>): SourceRef {
  return map[country] ?? map.GLOBAL;
}

export function generatePreventiveCarePlan(input: PreventivePlanInput): GeneratedPreventivePlan {
  const age = Math.min(Math.max(Math.round(Number(input.age) || 0), 1), 110);
  const sex = input.sex ?? 'unspecified';
  const country = input.country ?? 'IN';
  const cond = (input.existingConditions ?? '').toLowerCase();
  const fam = (input.familyHistory ?? '').toLowerCase();
  const prev = (input.previousScreenings ?? '').toLowerCase();
  const risk = (input.riskFactors ?? '').toLowerCase();

  const hasDiabetesFamily = /diabet/.test(fam) || /diabet/.test(cond);
  const hasHeartFamily = /(heart|cardiac|stroke|hypertens|blood pressure|bp)/.test(fam);
  const hasBreastFamily = /(breast|ovarian|brca)/.test(fam);
  const hasColonFamily = /(colon|colorectal|bowel|polyp)/.test(fam);
  const hasOsteoRisk = /(osteopor|fracture|steroid|menopaus|thyroid)/.test(`${cond} ${fam} ${risk}`);
  const hasOverweightNote = /(obesity|overweight|bmi|waist)/.test(`${cond} ${risk}`);

  const warnings: string[] = [];
  if (sex === 'unspecified' || sex === 'intersex_or_other') {
    warnings.push(
      'Sex-specific screening eligibility (such as cervical, breast, or prostate discussions) cannot be confirmed without discussing anatomy and personal history with a clinician.',
    );
  }
  if (!input.previousScreenings || input.previousScreenings.trim().length < 2) {
    warnings.push(
      'Previous screening history was left blank. Share prior test dates with your doctor before repeating screenings so intervals match authoritative guidelines.',
    );
  }
  if (input.smokingStatus === 'current' && typeof input.packYears !== 'number') {
    warnings.push(
      'Smoking pack-years were not provided, so lung screening eligibility cannot be determined here.',
    );
  }

  const recs: ScreeningRecommendation[] = [];

  // 1. Routine health checkup
  recs.push({
    id: 'routine-checkup',
    service: 'Routine Preventive Health Checkup',
    category: 'Routine & Vitals',
    relevance: 'Provides a baseline review of medical history, medications, growth/weight metrics, and mental wellbeing.',
    eligibilityStatus: 'recommended_to_discuss',
    eligibilityCriteria: 'Adults of all ages; frequency depends on age, chronic conditions, and national primary-care norms.',
    suggestedTiming: 'Discuss individualized visit spacing with a primary care clinician (often periodic or annually for ongoing conditions).',
    limitations: 'Routine checkups do not catch every condition without symptom-guided evaluation.',
    whenToConsultDoctor: 'Whenever new persistent symptoms, unexplained weight changes, or medication questions arise.',
    ...(() => {
      const s = pickSource(country, {
        IN: { label: 'MoHFW India — NP-NCD Operational Guidelines', url: 'https://mohfw.gov.in/', date: '2023' },
        US: { label: 'CDC — Preventive Health Services', url: 'https://www.cdc.gov/prevention/', date: '2024' },
        UK: { label: 'NHS Health Check Overview', url: 'https://www.nhs.uk/conditions/nhs-health-check/', date: '2024' },
        GLOBAL: { label: 'WHO Primary Health Care Guidance', url: 'https://www.who.int/health-topics/primary-health-care', date: '2024' },
      });
      return { source: s.label, sourceUrl: s.url, guidelineDate: s.date };
    })(),
  });

  // 2. Blood pressure screening
  recs.push({
    id: 'blood-pressure',
    service: 'Blood Pressure (Hypertension) Screening',
    category: 'Metabolic & Heart',
    relevance: 'High blood pressure often produces no warning symptoms while increasing heart, stroke, and kidney risk.',
    eligibilityStatus: age >= 18 ? 'recommended_to_discuss' : 'conditional',
    eligibilityCriteria:
      country === 'IN'
        ? 'Adults aged 30+ in India’s population screening program, and earlier when risk factors or symptoms exist.'
        : 'Adults aged 18+; closer monitoring if BP is elevated, age ≥40, or cardiometabolic risk factors are present.',
    suggestedTiming:
      country === 'IN'
        ? 'Annual screening in MoHFW NP-NCD programs for adults 30+, or as advised by your doctor.'
        : 'At least annually for adults ≥40 or with higher risk; every 3–5 years for healthy low-risk adults 18–39 (USPSTF).',
    limitations: 'A single elevated reading does not confirm hypertension; confirm with repeated or home/ambulatory readings.',
    whenToConsultDoctor: 'Repeated readings ≥140/90 mmHg, or urgent care immediately for severe readings with chest pain, vision change, or breathlessness.',
    ...(() => {
      const s = pickSource(country, {
        IN: { label: 'MoHFW India — NP-NCD Hypertension Screening', url: 'https://mohfw.gov.in/', date: '2023' },
        US: { label: 'USPSTF — Hypertension in Adults Screening (Grade A)', url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/hypertension-in-adults-screening', date: '2021' },
        UK: { label: 'NHS — High Blood Pressure Testing', url: 'https://www.nhs.uk/conditions/high-blood-pressure-hypertension/', date: '2024' },
        GLOBAL: { label: 'WHO — Guideline for Hypertension Treatment', url: 'https://www.who.int/publications/i/item/9789240033986', date: '2021' },
      });
      return { source: s.label, sourceUrl: s.url, guidelineDate: s.date };
    })(),
  });

  // 3. Diabetes screening
  if (age >= 30 || hasDiabetesFamily || hasOverweightNote || /pcos|gestational/.test(cond)) {
    recs.push({
      id: 'diabetes-screening',
      service: 'Type 2 Diabetes & Blood Glucose Screening',
      category: 'Metabolic & Heart',
      relevance: hasDiabetesFamily
        ? 'Family or personal metabolic history raises lifetime diabetes risk, making early blood-sugar review valuable.'
        : 'Detects prediabetes and asymptomatic Type 2 diabetes earlier when lifestyle support is most effective.',
      eligibilityStatus: 'recommended_to_discuss',
      eligibilityCriteria:
        country === 'IN'
          ? 'Adults aged 30+ in national screening, or younger with family history, high waist circumference, or gestational diabetes history.'
          : 'Adults aged 35–70 with overweight/obesity (USPSTF), or earlier when elevated risk factors apply (e.g. South Asian ancestry, family history).',
      suggestedTiming:
        'Discuss fasting glucose or HbA1c frequency with your clinician; USPSTF notes repeating roughly every 3 years when initial results are normal.',
      limitations: 'HbA1c can be affected by anemia, hemoglobin variants, or pregnancy—a clinician should select the right test.',
      whenToConsultDoctor: 'Increased thirst, frequent urination, unexplained fatigue, or slow-healing wounds.',
      ...(() => {
        const s = pickSource(country, {
          IN: { label: 'ICMR / MoHFW India — Diabetes Screening Guidance', url: 'https://www.icmr.gov.in/', date: '2023' },
          US: { label: 'USPSTF — Prediabetes & Type 2 Diabetes Screening', url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/screening-for-prediabetes-and-type-2-diabetes', date: '2021' },
          UK: { label: 'NHS Health Check — Diabetes Risk Assessment', url: 'https://www.nhs.uk/conditions/nhs-health-check/', date: '2024' },
          GLOBAL: { label: 'WHO — Diagnosis & Management of Type 2 Diabetes', url: 'https://www.who.int/health-topics/diabetes', date: '2024' },
        });
        return { source: s.label, sourceUrl: s.url, guidelineDate: s.date };
      })(),
    });
  }

  // 4. Cardiovascular & lipid evaluation
  if (age >= 25 || hasHeartFamily || input.smokingStatus === 'current' || /cholesterol|lipid/.test(cond)) {
    recs.push({
      id: 'cardiovascular-lipid',
      service: 'Cardiovascular Risk & Lipid Profile Evaluation',
      category: 'Metabolic & Heart',
      relevance: 'Combines blood pressure, cholesterol, tobacco history, and diabetes status to guide heart-prevention priorities.',
      eligibilityStatus: age >= 40 || hasHeartFamily || input.smokingStatus === 'current' ? 'recommended_to_discuss' : 'conditional',
      eligibilityCriteria:
        country === 'UK'
          ? 'NHS Health Check invites eligible adults aged 40–74 without pre-existing cardiovascular disease.'
          : 'Commonly evaluated starting at age 40 (or younger with family history of early heart disease, diabetes, or tobacco use).',
      suggestedTiming: 'Frequency is individualized by baseline lipid levels and overall cardiovascular risk; confirm interval with your doctor.',
      limitations: 'Standard lipid ratios alone do not reflect every risk factor such as Lp(a), diet, or stress.',
      whenToConsultDoctor: 'New exertional chest discomfort, shortness of breath, dizziness, or palpitations (seek emergency care for acute symptoms).',
      ...(() => {
        const s = pickSource(country, {
          IN: { label: 'ICMR-NIN & MoHFW Preventive NCD Guidance', url: 'https://www.nin.res.in/', date: '2024' },
          US: { label: 'CDC — Cholesterol Screening & Prevention', url: 'https://www.cdc.gov/cholesterol/prevention/index.html', date: '2024' },
          UK: { label: 'NHS Health Check — Heart Risk', url: 'https://www.nhs.uk/conditions/nhs-health-check/', date: '2024' },
          GLOBAL: { label: 'WHO — Cardiovascular Diseases Fact Sheet', url: 'https://www.who.int/news-room/fact-sheets/detail/cardiovascular-diseases-(cvds)', date: '2021' },
        });
        return { source: s.label, sourceUrl: s.url, guidelineDate: s.date };
      })(),
    });
  }

  // 5. Cancer screening (strictly guideline-gated by age, sex, and risk info)
  if (sex === 'female') {
    if (age >= 21 && age <= 65) {
      recs.push({
        id: 'cervical-screening',
        service: 'Cervical Cancer Screening Discussion',
        category: 'Cancer Screening',
        relevance: 'Regular screening detects precancerous cervical changes early when treatment is highly effective.',
        eligibilityStatus: country === 'IN' && age < 30 ? 'conditional' : 'recommended_to_discuss',
        eligibilityCriteria:
          country === 'IN'
            ? 'MoHFW recommends screening women aged 30–65 years.'
            : country === 'UK'
              ? 'NHS invites women and people with a cervix aged 25–64.'
              : 'USPSTF covers ages 21–65 (cytology, hrHPV, or co-testing depending on age band).',
        suggestedTiming:
          country === 'UK'
            ? 'Per NHS invitation schedule (every 3 or 5 years depending on age/HPV result).'
            : country === 'IN'
              ? 'Every 5 years per MoHFW guidance where VIA/HPV testing is used.'
              : 'Every 3 years (Pap, 21–29) or every 3–5 years depending on Pap vs hrHPV testing (30–65).',
        limitations: 'Requires clinical confirmation of prior abnormal results or surgical history (e.g. hysterectomy).',
        whenToConsultDoctor: 'Unusual bleeding, pelvic pain, or overdue screening.',
        ...(() => {
          const s = pickSource(country, {
            IN: { label: 'MoHFW India — National Cancer Screening Guidelines', url: 'https://mohfw.gov.in/', date: '2023' },
            US: { label: 'USPSTF — Cervical Cancer Screening', url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/cervical-cancer-screening', date: '2018' },
            UK: { label: 'NHS — Cervical Screening Program', url: 'https://www.nhs.uk/conditions/cervical-screening/', date: '2024' },
            GLOBAL: { label: 'WHO — Cervical Cancer Elimination Guidance', url: 'https://www.who.int/health-topics/cervical-cancer', date: '2024' },
          });
          return { source: s.label, sourceUrl: s.url, guidelineDate: s.date };
        })(),
      });
    }

    if (age >= 40 || hasBreastFamily) {
      recs.push({
        id: 'breast-screening',
        service: 'Breast Cancer Screening Discussion',
        category: 'Cancer Screening',
        relevance: hasBreastFamily
          ? 'Family history of breast or ovarian cancer warrants an individualized early risk conversation.'
          : 'Age-appropriate breast screening helps detect cancers earlier.',
        eligibilityStatus: age >= 40 ? 'recommended_to_discuss' : 'needs_more_info',
        eligibilityCriteria:
          country === 'US'
            ? 'USPSTF (2024 update) recommends biennial screening mammography for women aged 40–74.'
            : country === 'UK'
              ? 'NHS Breast Screening invites women aged 50–71 every 3 years.'
              : 'MoHFW India programs emphasize clinical breast examination for ages 30–65 alongside risk-based imaging.',
        suggestedTiming: 'Confirm starting age and interval (clinical exam vs mammography) with your clinician based on national guidance and family risk.',
        limitations: 'Screening can result in false positives or missed lesions; always investigate new lumps promptly even between screens.',
        whenToConsultDoctor: 'Any new breast lump, skin dimpling, nipple discharge, or localized pain.',
        ...(() => {
          const s = pickSource(country, {
            IN: { label: 'MoHFW India — NP-NCD Breast Screening', url: 'https://mohfw.gov.in/', date: '2023' },
            US: { label: 'USPSTF — Breast Cancer Screening (2024 Update)', url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/breast-cancer-screening', date: '2024' },
            UK: { label: 'NHS — Breast Screening Overview', url: 'https://www.nhs.uk/conditions/breast-screening-mammogram/', date: '2024' },
            GLOBAL: { label: 'WHO — Breast Cancer Fact Sheet', url: 'https://www.who.int/news-room/fact-sheets/detail/breast-cancer', date: '2024' },
          });
          return { source: s.label, sourceUrl: s.url, guidelineDate: s.date };
        })(),
      });
    }
  }

  if (age >= 45 || hasColonFamily) {
    recs.push({
      id: 'colorectal-screening',
      service: 'Colorectal Cancer Screening Discussion',
      category: 'Cancer Screening',
      relevance: hasColonFamily
        ? 'A family history of colorectal cancer or polyps may require earlier or more frequent evaluation.'
        : 'Stool-based tests or colonoscopy can find precancerous polyps before symptoms start.',
      eligibilityStatus: age >= 45 && age <= 75 ? 'recommended_to_discuss' : 'conditional',
      eligibilityCriteria:
        country === 'UK'
          ? 'NHS bowel screening invites eligible adults aged 54–74 (expanding to 50) using FIT home kits.'
          : 'USPSTF recommends screening ages 45–75; discuss earlier options if strong family history or bowel disease exists.',
      suggestedTiming: 'Interval varies by test chosen (e.g., stool FIT vs colonoscopy)—do not guess intervals without clinician review.',
      limitations: 'Positive non-invasive stool tests require follow-up colonoscopy for evaluation.',
      whenToConsultDoctor: 'Rectal bleeding, persistent change in bowel habits, unexplained anemia, or weight loss.',
      ...(() => {
        const s = pickSource(country, {
          IN: { label: 'WHO / ICMR Risk-Based GI Screening Info', url: 'https://www.who.int/news-room/fact-sheets/detail/colorectal-cancer', date: '2023' },
          US: { label: 'USPSTF — Colorectal Cancer Screening', url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/colorectal-cancer-screening', date: '2021' },
          UK: { label: 'NHS — Bowel Cancer Screening', url: 'https://www.nhs.uk/conditions/bowel-cancer-screening/', date: '2024' },
          GLOBAL: { label: 'WHO — Colorectal Cancer Guidance', url: 'https://www.who.int/news-room/fact-sheets/detail/colorectal-cancer', date: '2023' },
        });
        return { source: s.label, sourceUrl: s.url, guidelineDate: s.date };
      })(),
    });
  }

  // Oral cancer note especially relevant for India / tobacco users
  if (country === 'IN' || input.smokingStatus === 'current' || /tobacco|betel|gutka|chew/.test(risk)) {
    recs.push({
      id: 'oral-screening',
      service: 'Oral Health & Oral Cancer Visual Exam',
      category: 'Cancer Screening',
      relevance: 'Important preventive check where tobacco or betel-quid exposure exists, and routine dental care for all adults.',
      eligibilityStatus: 'recommended_to_discuss',
      eligibilityCriteria: country === 'IN' ? 'MoHFW recommends visual oral cavity screening for adults aged 30+.' : 'Recommended during routine dental checkups, especially with tobacco/alcohol history.',
      suggestedTiming: 'Discuss periodic visual exam during dental visits (or every 5 years in public NP-NCD programs where offered).',
      limitations: 'Visual screening cannot replace biopsy for suspicious persistent patches or ulcers.',
      whenToConsultDoctor: 'Any mouth ulcer or white/red patch lasting more than 2 weeks.',
      source: country === 'IN' ? 'MoHFW India — NP-NCD Oral Screening' : 'CDC — Oral Cancer Prevention',
      sourceUrl: country === 'IN' ? 'https://mohfw.gov.in/' : 'https://www.cdc.gov/oral-health/prevention/index.html',
      guidelineDate: '2023',
    });
  }

  // Men's health prostate discussion
  if (sex === 'male' && age >= 55 && age <= 69) {
    recs.push({
      id: 'prostate-discussion',
      service: 'Prostate Health (Shared Decision-Making)',
      category: 'Life-Stage Care',
      relevance: 'PSA testing involves both potential benefits and false-positive/overtreatment trade-offs.',
      eligibilityStatus: 'conditional',
      eligibilityCriteria: 'Men aged 55–69 (or earlier if family history or higher baseline risk).',
      suggestedTiming: 'Only after an informed discussion of pros and cons with your clinician; not universally mandated.',
      limitations: 'Elevated PSA can come from non-cancerous enlargement or infection.',
      whenToConsultDoctor: 'Urinary difficulty, blood in urine, or strong family history of prostate cancer.',
      source: 'USPSTF / NHS Informed Choice Guidance',
      sourceUrl: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/prostate-cancer-screening',
      guidelineDate: '2018',
    });
  }

  // Lung screening eligibility note ONLY if smoker >=50
  if (age >= 50 && age <= 80 && (input.smokingStatus === 'current' || input.smokingStatus === 'former')) {
    const sufficientPackYears = typeof input.packYears === 'number' && input.packYears >= 20;
    recs.push({
      id: 'lung-screening-discussion',
      service: 'Lung Cancer Screening Eligibility Review',
      category: 'Cancer Screening',
      relevance: 'Low-dose CT screening is reserved for adults with substantial smoking history; cessation remains the strongest protection.',
      eligibilityStatus: sufficientPackYears ? 'recommended_to_discuss' : 'needs_more_info',
      eligibilityCriteria: 'USPSTF references ages 50–80 with ≥20 pack-year history who currently smoke or quit within the past 15 years.',
      suggestedTiming: 'Do not self-schedule; review exact pack-years and quit date with your doctor first.',
      limitations: 'Not supported for light smokers or never-smokers; false positives can lead to follow-up imaging.',
      whenToConsultDoctor: 'Persistent cough, coughing up blood, unexplained weight loss, or shortness of breath.',
      source: 'USPSTF — Lung Cancer Screening',
      sourceUrl: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/lung-cancer-screening',
      guidelineDate: '2021',
    });
  }

  // 6. Eye & Dental health
  recs.push({
    id: 'eye-health',
    service: 'Comprehensive Eye & Vision Check',
    category: 'Sensory & Dental',
    relevance: hasDiabetesFamily
      ? 'Diabetes and hypertension affect small retinal blood vessels early, before vision blurs.'
      : 'Monitors refractive changes, eye pressure, and age-related retinal changes.',
    eligibilityStatus: 'recommended_to_discuss',
    eligibilityCriteria: 'All adults; higher priority for age ≥40, diabetes, hypertension, or family history of glaucoma.',
    suggestedTiming: 'Discuss spacing with an eye-care specialist (often annually for people with diabetes; periodic otherwise).',
    limitations: 'Retail glasses checks alone may not assess retinal or optic-nerve health.',
    whenToConsultDoctor: 'Sudden vision loss, flashes/floaters, eye pain, or persistent blurriness.',
    source: 'WHO Vision Care & CDC Eye Health',
    sourceUrl: 'https://www.cdc.gov/vision-health/prevention/index.html',
    guidelineDate: '2024',
  });

  recs.push({
    id: 'dental-health',
    service: 'Routine Dental & Gum Health Check',
    category: 'Sensory & Dental',
    relevance: 'Prevents cavities and periodontal inflammation, which also correlates with systemic metabolic health.',
    eligibilityStatus: 'recommended_to_discuss',
    eligibilityCriteria: 'All age groups.',
    suggestedTiming: 'Confirm individualized cleaning/checkup interval with your dentist.',
    limitations: 'Oral self-inspection misses interdental decay and gum-pocket loss.',
    whenToConsultDoctor: 'Bleeding gums, loose teeth, toothache, or facial swelling.',
    source: 'WHO Oral Health & CDC Oral Health',
    sourceUrl: 'https://www.who.int/health-topics/oral-health',
    guidelineDate: '2023',
  });

  // 7. Bone health
  if (age >= 50 || hasOsteoRisk) {
    recs.push({
      id: 'bone-health',
      service: 'Bone Density & Fracture Risk Review',
      category: 'Bone Health',
      relevance: 'Identifies bone-density loss before a low-trauma fracture occurs.',
      eligibilityStatus: (sex === 'female' && age >= 65) || hasOsteoRisk ? 'recommended_to_discuss' : 'conditional',
      eligibilityCriteria:
        'USPSTF advises DEXA screening for women ≥65 and younger postmenopausal women at elevated risk; men with fracture/steroid risk should also ask.',
      suggestedTiming: 'Interval is individualized based on baseline bone density results.',
      limitations: 'Supplements should not be started at high doses without medical assessment.',
      whenToConsultDoctor: 'Height loss, low-impact fractures, or prolonged corticosteroid use.',
      source: 'USPSTF — Osteoporosis Screening',
      sourceUrl: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/osteoporosis-to-prevent-fractures-screening',
      guidelineDate: '2024',
    });
  }

  // 8. Vaccination review
  recs.push({
    id: 'vaccination-review',
    service: 'Adult Vaccination Status Review',
    category: 'Vaccination Review',
    relevance: 'Immunity wanes over time and updated boosters protect against severe respiratory, liver, and preventable infections.',
    eligibilityStatus: 'recommended_to_discuss',
    eligibilityCriteria: 'All adults; tailored by age, pregnancy, travel, occupation, and chronic conditions.',
    suggestedTiming: 'Review vaccination records during routine preventive visits.',
    limitations: 'Eligibility and vaccine brands differ by country and health status.',
    whenToConsultDoctor: 'Before international travel, pregnancy, or starting immunosuppressive therapy.',
    ...(() => {
      const s = pickSource(country, {
        IN: { label: 'MoHFW India / WHO Immunization Schedules', url: 'https://www.who.int/teams/immunization-vaccines-and-biologicals', date: '2024' },
        US: { label: 'CDC — Adult Immunization Schedule', url: 'https://www.cdc.gov/vaccines/hcp/imz-schedules/adult-age.html', date: '2024' },
        UK: { label: 'NHS — Vaccinations Overview', url: 'https://www.nhs.uk/vaccinations/', date: '2024' },
        GLOBAL: { label: 'WHO — Immunization Guidance', url: 'https://www.who.int/health-topics/vaccines-and-immunization', date: '2024' },
      });
      return { source: s.label, sourceUrl: s.url, guidelineDate: s.date };
    })(),
  });

  // Skip duplicating already-mentioned note cleanly
  if (prev.includes('mammogram') || prev.includes('pap') || prev.includes('colonoscopy')) {
    warnings.push(
      'You noted prior screenings—bring exact dates and reports to your clinician so they can adjust your next due dates accurately.',
    );
  }

  const vaccinationTopics = [
    'Annual seasonal influenza vaccine (ask based on age/conditions)',
    'Tdap / tetanus-diphtheria booster status (typically every 10 years)',
    'Hepatitis B immunity review for unvaccinated adults',
    age >= 50 ? 'Shingles (herpes zoster) vaccine eligibility discussion' : 'HPV vaccination eligibility review (catch-up depends on age & country)',
    age >= 60 ? 'Pneumococcal & RSV vaccine eligibility discussion' : 'Travel-specific vaccines if planning regional/international travel',
  ];

  return {
    title: `Preventive Care Plan · Age ${age} (${country})`,
    country,
    countryLabel: getCountryLabel(country),
    age,
    sex,
    summary: `Generated ${recs.length} educational preventive care discussion topics aligned with ${getCountryLabel(country)} public health guidelines. This plan does not diagnose conditions or confirm clinical eligibility without your doctor reviewing prior records.`,
    insufficientInfoWarnings: warnings,
    recommendations: recs,
    measurementsToMonitor: [
      'Resting blood pressure (mmHg) — keep a dated log if readings trend elevated',
      'Waist circumference and body weight trend over time (rather than daily swings)',
      'Fasting blood glucose / HbA1c if recommended by your clinician',
      'Lipid panel (total, LDL, HDL cholesterol, and triglycerides)',
      'Resting heart rate, sleep consistency, and weekly movement minutes',
    ],
    vaccinationTopics,
    lifestyleSuggestions: [
      input.smokingStatus === 'current'
        ? 'Ask about evidence-based tobacco cessation support (counseling and approved therapies).'
        : 'Maintain a tobacco-free and low secondhand-smoke environment.',
      'Limit alcohol intake and avoid heavy episodic drinking.',
      'Aim for 7–9 hours of consistent sleep with regular bed/wake timing.',
      'Practice daily stress-recovery habits (short walks, breathing exercises, social connection).',
    ],
    nutritionAndActivityGuidance: [
      country === 'IN'
        ? 'Follow ICMR-NIN 2024 dietary guidance: emphasize vegetables, pulses, whole grains/millets, modest oils, and low added sugar and salt.'
        : 'Prioritize vegetables, fruits, legumes, whole grains, lean proteins, and limited ultra-processed foods.',
      'Target at least 150 minutes/week of moderate aerobic movement plus 2 strength/resistance sessions, adjusted to your abilities and medical clearance.',
    ],
    questionsForDoctor: [
      'Based on my prior test dates and family history, which screenings are actually due this year?',
      'Which blood tests or imaging checks are NOT necessary for me right now?',
      'How do my country guidelines and personal risk factors change my recommended screening interval?',
      'Are any adult vaccines or boosters overdue for my age or travel plans?',
    ],
    medicalEscalation: [
      'Seek emergency care immediately (India: 112 / 108 · US: 911 · UK: 999) for chest pain, severe shortness of breath, facial droop/weakness, sudden confusion, or uncontrolled bleeding.',
      'Do not wait for a routine preventive checkup if you notice new lumps, persistent unexplained bleeding, prolonged fever, or unintentional weight loss.',
    ],
    disclaimer:
      'Educational preventive healthcare guidance only. Screening eligibility and intervals depend on individual medical history, prior test results, and licensed clinician judgment.',
    generatedAt: new Date().toISOString(),
  };
}
