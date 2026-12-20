export type ExerciseGoal = 'weight_management' | 'strength' | 'cardio' | 'mobility' | 'stress_relief';
export type FitnessLevel = 'beginner' | 'intermediate' | 'advanced';
export type EquipmentOption = 'none' | 'minimal' | 'gym';

export interface ExerciseRecommendationInput {
  goal: ExerciseGoal;
  fitnessLevel: FitnessLevel;
  equipment: EquipmentOption;
  medicalConditions?: string;
  injuries?: string;
  mobilityRestrictions?: string;
  minutesPerSession: number;
  daysPerWeek: number;
}

export interface RecommendedExercise {
  name: string;
  goal: ExerciseGoal;
  fitnessLevel: FitnessLevel;
  intensity: string;
  duration: string;
  frequency: string;
  equipment: string;
  instructions: string;
  precautions: string;
  recoveryGuidance: string;
}

export interface ExercisePlanOutput {
  summary: string;
  safetyBanner?: string;
  exercises: RecommendedExercise[];
  recoveryNote: string;
}

interface ExerciseTemplate extends RecommendedExercise {
  tags: ('low_impact' | 'seated_ok' | 'knee_safe' | 'back_safe' | 'shoulder_safe')[];
  equipmentTier: EquipmentOption[];
}

const EXERCISE_LIBRARY: ExerciseTemplate[] = [
  {
    name: 'Brisk Level-Ground Walking',
    goal: 'cardio',
    fitnessLevel: 'beginner',
    intensity: 'Moderate (talk-test: short sentences)',
    duration: '20–30 minutes',
    frequency: '5 days / week',
    equipment: 'Comfortable walking shoes',
    instructions: 'Start with 3 minutes of easy strolling, maintain upright posture with relaxed arm swing for the main block, and finish with 3 minutes slow cool-down.',
    precautions: 'Choose even surfaces. Pause if dizzy, breathless at rest, or experiencing chest discomfort.',
    recoveryGuidance: 'Light calf/hip stretching and hydration after walking.',
    tags: ['low_impact', 'back_safe', 'shoulder_safe'],
    equipmentTier: ['none', 'minimal', 'gym'],
  },
  {
    name: 'Seated Chair Marching & Arm Circles',
    goal: 'mobility',
    fitnessLevel: 'beginner',
    intensity: 'Light to Moderate',
    duration: '12–15 minutes',
    frequency: '4–6 days / week',
    equipment: 'Sturdy armless chair',
    instructions: 'Sit tall near the front edge of the chair. Alternate lifting knees smoothly at a rhythmic pace for 45 seconds, rest 15 seconds, then perform gentle controlled shoulder circles.',
    precautions: 'Keep feet planted softly and stop immediately if sharp joint pain develops.',
    recoveryGuidance: 'Finish with 5 slow diaphragmatic breaths.',
    tags: ['low_impact', 'seated_ok', 'knee_safe', 'back_safe'],
    equipmentTier: ['none', 'minimal', 'gym'],
  },
  {
    name: 'Chair-Assisted Sit-to-Stand',
    goal: 'strength',
    fitnessLevel: 'beginner',
    intensity: 'Moderate (RPE 5–6/10)',
    duration: '2–3 sets × 8–12 reps',
    frequency: '2–3 non-consecutive days / week',
    equipment: 'Sturdy chair (no wheels)',
    instructions: 'Feet hip-width apart. Lean torso slightly forward, press through heels to stand tall, then lower slowly with control over 3 seconds back to the chair.',
    precautions: 'Use armrests if balance is uncertain. Avoid if recovering from acute knee flare without clinician guidance.',
    recoveryGuidance: 'Rest 60–90 seconds between sets and 48 hours before training legs again.',
    tags: ['low_impact', 'back_safe', 'shoulder_safe'],
    equipmentTier: ['none', 'minimal', 'gym'],
  },
  {
    name: 'Wall or Incline Push-Ups',
    goal: 'strength',
    fitnessLevel: 'beginner',
    intensity: 'Moderate',
    duration: '2–3 sets × 8–12 reps',
    frequency: '2–3 days / week',
    equipment: 'Wall or stable counter',
    instructions: 'Place hands slightly wider than shoulders against the wall or counter. Keep body in one straight line, bend elbows to lower chest softly, and press back without shrugging shoulders.',
    precautions: 'Reduce depth or switch to isometric wall holds if wrist or shoulder discomfort occurs.',
    recoveryGuidance: 'Gentle chest doorway stretch for 20 seconds post-set.',
    tags: ['low_impact', 'knee_safe', 'back_safe'],
    equipmentTier: ['none', 'minimal', 'gym'],
  },
  {
    name: 'Resistance-Band Seated Rows',
    goal: 'strength',
    fitnessLevel: 'intermediate',
    intensity: 'Moderate (RPE 6–7/10)',
    duration: '3 sets × 10–14 reps',
    frequency: '2–3 days / week',
    equipment: 'Light-to-medium resistance band',
    instructions: 'Anchor the band around sturdy feet or a door anchor while seated tall. Pull elbows close beside your ribs, squeeze shoulder blades together for 1 second, and return slowly.',
    precautions: 'Keep neck relaxed and avoid shrugging traps toward your ears.',
    recoveryGuidance: 'Rest 60 seconds between sets and gently stretch upper back.',
    tags: ['low_impact', 'seated_ok', 'knee_safe', 'back_safe'],
    equipmentTier: ['minimal', 'gym'],
  },
  {
    name: 'Stationary Cycling Intervals',
    goal: 'weight_management',
    fitnessLevel: 'intermediate',
    intensity: 'Moderate (Zone 2–3)',
    duration: '25–35 minutes',
    frequency: '3–4 days / week',
    equipment: 'Stationary bike',
    instructions: 'Warm up 5 minutes easy. Alternate 3 minutes steady moderate resistance with 2 minutes lighter spinning; cool down 5 minutes.',
    precautions: 'Adjust seat height so the knee retains a slight bend at the bottom of the pedal stroke.',
    recoveryGuidance: 'Rehydrate and walk easily for 3 minutes after dismounting.',
    tags: ['low_impact', 'seated_ok', 'back_safe', 'shoulder_safe'],
    equipmentTier: ['gym'],
  },
  {
    name: 'Glute Bridges',
    goal: 'strength',
    fitnessLevel: 'beginner',
    intensity: 'Light to Moderate',
    duration: '2–3 sets × 10–15 reps',
    frequency: '2–3 days / week',
    equipment: 'Exercise mat or firm surface',
    instructions: 'Lie on back with knees bent and feet flat. Engage glutes gently, lift hips until shoulders-hips-knees align without arching lower back, hold 2 seconds, and lower slowly.',
    precautions: 'Stop if lower back cramps; keep lift modest and brace core lightly.',
    recoveryGuidance: 'Single knee-to-chest stretch for 20 seconds each side.',
    tags: ['low_impact', 'knee_safe', 'shoulder_safe'],
    equipmentTier: ['none', 'minimal', 'gym'],
  },
  {
    name: 'Low-Impact Step-Touch Cardio Flow',
    goal: 'weight_management',
    fitnessLevel: 'beginner',
    intensity: 'Moderate',
    duration: '15–20 minutes',
    frequency: '3–5 days / week',
    equipment: 'None',
    instructions: 'Step side-to-side smoothly while gently swinging elbows or reaching overhead within comfort. Maintain steady breathing without jumping.',
    precautions: 'Skip overhead reaches if shoulder injury is active; keep steps small for knee comfort.',
    recoveryGuidance: 'Slow breathing cool-down and light quad/hamstring stretches.',
    tags: ['low_impact', 'back_safe'],
    equipmentTier: ['none', 'minimal', 'gym'],
  },
  {
    name: 'Dumbbell Goblet Squat (or Box Squat)',
    goal: 'strength',
    fitnessLevel: 'advanced',
    intensity: 'Moderate-Vigorous (RPE 7–8/10)',
    duration: '3–4 sets × 8–10 reps',
    frequency: '2 days / week',
    equipment: 'Dumbbell or kettlebell',
    instructions: 'Hold one weight close at chest height. Brace trunk, sit hips back and down between knees keeping heels planted, and drive tall.',
    precautions: 'Use a chair target to limit depth if knees are sensitive; avoid holding breath.',
    recoveryGuidance: '90–120 seconds rest between sets; light mobility day following.',
    tags: ['shoulder_safe'],
    equipmentTier: ['minimal', 'gym'],
  },
  {
    name: 'Diaphragmatic Breathing & Thoracic Mobility',
    goal: 'stress_relief',
    fitnessLevel: 'beginner',
    intensity: 'Light restorative',
    duration: '10–12 minutes',
    frequency: 'Daily or 5–7 days / week',
    equipment: 'Mat or chair',
    instructions: 'Perform 4-second nasal inhale into the lower ribs, 6-second slow exhale for 5 minutes, followed by gentle seated spinal twists and neck side-tilts.',
    precautions: 'Move slowly without forcing range of motion; stop if lightheaded.',
    recoveryGuidance: 'Ideal right after work or before sleep to reduce stress tension.',
    tags: ['low_impact', 'seated_ok', 'knee_safe', 'back_safe', 'shoulder_safe'],
    equipmentTier: ['none', 'minimal', 'gym'],
  },
  {
    name: 'Cat-Cow & Bird-Dog Core Stability',
    goal: 'mobility',
    fitnessLevel: 'intermediate',
    intensity: 'Light to Moderate',
    duration: '12–15 minutes',
    frequency: '3–4 days / week',
    equipment: 'Exercise mat',
    instructions: 'Start on hands and knees. Move slowly between gentle spine rounding and extension for 8 breaths, then extend opposite arm and leg smoothly while keeping hips level.',
    precautions: 'Use padded knee support or switch to seated posture if knees/wrists are tender.',
    recoveryGuidance: 'Rest briefly in gentle child’s pose or seated forward fold.',
    tags: ['low_impact', 'back_safe'],
    equipmentTier: ['none', 'minimal', 'gym'],
  },
];

export function generatePersonalizedExercisePlan(input: ExerciseRecommendationInput): ExercisePlanOutput {
  const lowerCond = (input.medicalConditions ?? '').toLowerCase();
  const lowerInj = (input.injuries ?? '').toLowerCase();
  const lowerMob = (input.mobilityRestrictions ?? '').toLowerCase();
  const combinedNotes = `${lowerCond} ${lowerInj} ${lowerMob}`;

  const needsSeated = /wheelchair|seated|unable to stand|severe balance|fall risk/.test(combinedNotes);
  const kneeCaution = /knee|acl|meniscus|arthritis/.test(combinedNotes);
  const backCaution = /back|spine|disc|sciatica/.test(combinedNotes);
  const shoulderCaution = /shoulder|rotator/.test(combinedNotes);
  const cardiacCaution = /heart|cardiac|chest|angina|uncontrolled bp|hypertension/.test(combinedNotes);

  let safetyBanner: string | undefined;
  if (cardiacCaution) {
    safetyBanner =
      'Because you noted a cardiovascular condition, start with gentle low-impact activity and confirm intensity limits with your physician before vigorous exercise. Stop immediately for chest discomfort, dizziness, or unusual breathlessness.';
  } else if (needsSeated || kneeCaution || backCaution || shoulderCaution) {
    safetyBanner =
      'Your plan has been filtered toward joint-friendly, low-impact options matching your reported injuries or mobility restrictions. Stop if any exercise causes sharp pain.';
  }

  const eligible = EXERCISE_LIBRARY.filter((ex) => {
    if (!ex.equipmentTier.includes(input.equipment)) return false;
    if (needsSeated && !ex.tags.includes('seated_ok')) return false;
    if (kneeCaution && !ex.tags.includes('knee_safe')) return false;
    if (backCaution && !ex.tags.includes('back_safe')) return false;
    if (shoulderCaution && !ex.tags.includes('shoulder_safe')) return false;
    if (cardiacCaution && ex.fitnessLevel === 'advanced') return false;
    return true;
  });

  const sorted = [...eligible].sort((a, b) => {
    const aScore =
      (a.goal === input.goal ? 4 : 0) +
      (a.fitnessLevel === input.fitnessLevel ? 2 : 0) +
      (a.tags.includes('low_impact') ? 1 : 0);
    const bScore =
      (b.goal === input.goal ? 4 : 0) +
      (b.fitnessLevel === input.fitnessLevel ? 2 : 0) +
      (b.tags.includes('low_impact') ? 1 : 0);
    return bScore - aScore;
  });

  const maxCount = input.minutesPerSession >= 30 ? 4 : 3;
  const chosen = (sorted.length > 0 ? sorted : EXERCISE_LIBRARY.slice(0, 3)).slice(0, maxCount);

  return {
    summary: `Personalized ${input.fitnessLevel} plan (${input.daysPerWeek} days/week, ~${input.minutesPerSession} min/session) tailored for ${input.goal.replace('_', ' ')} with ${input.equipment} equipment.`,
    safetyBanner,
    exercises: chosen.map(({ tags: _t, equipmentTier: _e, ...rest }) => {
      void _t;
      void _e;
      return rest;
    }),
    recoveryNote:
      'Allow at least 48 hours before repeating strength work for the same muscle group, hydrate before and after sessions, and prioritize 7–9 hours of sleep for recovery.',
  };
}

// =========================================================================
// INDIAN / SOUTH INDIAN / NORTH INDIAN NUTRITION PLANNER (IFCT-2017 grounded estimates)
// =========================================================================

export type RegionCuisine = 'indian_mixed' | 'south_indian' | 'north_indian';
export type DietPreference = 'vegetarian' | 'eggetarian' | 'non_vegetarian' | 'vegan';
export type NutritionGoal = 'maintain' | 'healthy_weight_loss' | 'muscle_support' | 'metabolic_balance';

export interface DietPlanInput {
  sex: 'female' | 'male';
  age: number;
  heightCm: number;
  weightKg: number;
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'active';
  regionStyle: RegionCuisine;
  preference: DietPreference;
  goal: NutritionGoal;
  allergies?: string;
  healthConditions?: string;
}

export interface MealOption {
  mealTime: 'Breakfast' | 'Lunch' | 'Evening Snack' | 'Dinner';
  title: string;
  items: string[];
  estimatedKcal: number;
  proteinG: number;
  tags: ('vegetarian' | 'eggetarian' | 'non_vegetarian' | 'vegan')[];
  contains?: string[]; // allergy keywords: dairy, gluten, peanut, egg, fish, soy
}

export interface GeneratedDietPlan {
  title: string;
  regionStyle: RegionCuisine;
  preference: DietPreference;
  goal: NutritionGoal;
  estimatedCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  meals: { mealTime: string; title: string; items: string[]; estimatedKcal: number; proteinG: number }[];
  notes: string[];
  allergiesAvoided: string;
  conditionsConsidered: string;
  estimationDisclaimer: string;
}

// Representative IFCT-2017 / ICMR-NIN-aligned cooked portion estimates (approximate)
const REGIONAL_MEALS: Record<RegionCuisine, MealOption[]> = {
  south_indian: [
    {
      mealTime: 'Breakfast',
      title: 'Steamed Idli & Vegetable Sambar',
      items: ['2 steamed idlis (fermented rice-urad batter)', '1 bowl lentil sambar with drumsticks & carrot', '2 tbsp roasted chana/mint chutney'],
      estimatedKcal: 360,
      proteinG: 14,
      tags: ['vegetarian', 'eggetarian', 'non_vegetarian', 'vegan'],
    },
    {
      mealTime: 'Breakfast',
      title: 'Ragi Dosa & Moong Sprouts',
      items: ['2 crisp finger-millet (ragi) dosas', '1/2 bowl steamed green moong sprouts', 'Tomato-ginger chutney'],
      estimatedKcal: 370,
      proteinG: 15,
      tags: ['vegetarian', 'eggetarian', 'non_vegetarian', 'vegan'],
    },
    {
      mealTime: 'Lunch',
      title: 'Hand-Pounded Rice, Paruppu & Poriyal',
      items: ['1 cup cooked red/brown rice', '1 bowl toor dal paruppu (mild tadka)', '1 cup beans-coconut poriyal', '1 glass spiced buttermilk (chaas)'],
      estimatedKcal: 490,
      proteinG: 17,
      tags: ['vegetarian', 'eggetarian', 'non_vegetarian'],
      contains: ['dairy'],
    },
    {
      mealTime: 'Lunch',
      title: 'Kambu (Pearl Millet) Bhakri & Fish Curry',
      items: ['2 pearl millet rotis', '1 bowl coastal fish curry (moderate oil)', '1 cup cucumber-onion koshambari'],
      estimatedKcal: 510,
      proteinG: 30,
      tags: ['non_vegetarian'],
      contains: ['fish'],
    },
    {
      mealTime: 'Lunch',
      title: 'Vegetable Sambar Rice & Roasted Chana',
      items: ['1 bowl millet-vegetable sambar sadam', '1 cup cabbage-carrot thoran', '2 tbsp roasted chana dal'],
      estimatedKcal: 470,
      proteinG: 16,
      tags: ['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian'],
    },
    {
      mealTime: 'Evening Snack',
      title: 'Sundal & Unsweetened Filter Decoction / Herbal Tea',
      items: ['1 small bowl boiled chickpea/black-chana sundal with curry leaves', '1 medium guava or seasonal fruit'],
      estimatedKcal: 210,
      proteinG: 9,
      tags: ['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian'],
    },
    {
      mealTime: 'Dinner',
      title: 'Moong Dal Pesarattu & Vegetable Stew',
      items: ['2 green-gram pesarattu crepes', '1 bowl light vegetable stew (minimal coconut oil)', 'Mint chutney'],
      estimatedKcal: 410,
      proteinG: 19,
      tags: ['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian'],
    },
    {
      mealTime: 'Dinner',
      title: 'Egg Appam / Vegetable Stew',
      items: ['2 hoppers (appam)', '2 boiled eggs in light tomato-pepper curry', '1 cup sautéed spinach'],
      estimatedKcal: 430,
      proteinG: 20,
      tags: ['eggetarian', 'non_vegetarian'],
      contains: ['egg'],
    },
  ],
  north_indian: [
    {
      mealTime: 'Breakfast',
      title: 'Moong Dal Cheela & Mint Curd',
      items: ['2 savory yellow moong dal pancakes with grated carrot/spinach', '1/2 bowl plain low-fat curd (dahi)', 'Mint-coriander chutney'],
      estimatedKcal: 365,
      proteinG: 20,
      tags: ['vegetarian', 'eggetarian', 'non_vegetarian'],
      contains: ['dairy'],
    },
    {
      mealTime: 'Breakfast',
      title: 'Vegetable Poha with Roasted Chana',
      items: ['1.5 cups flattened rice poha with peas, curry leaves & lemon', '2 tbsp roasted chana', 'Fresh coriander'],
      estimatedKcal: 350,
      proteinG: 11,
      tags: ['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian'],
    },
    {
      mealTime: 'Lunch',
      title: 'Whole-Wheat Phulka, Dal Tadka & Palak Sabzi',
      items: ['2 whole-wheat phulkas (minimal ghee)', '1 bowl yellow toor/masoor dal tadka', '1 cup spinach (palak) stir-fry', 'Kachumber salad'],
      estimatedKcal: 495,
      proteinG: 19,
      tags: ['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian'],
      contains: ['gluten'],
    },
    {
      mealTime: 'Lunch',
      title: 'Rajma, Jeera Rice & Salad',
      items: ['1 bowl kidney-bean rajma masala', '3/4 cup cooked basmati/brown rice', '1 cup cucumber-tomato-onion salad'],
      estimatedKcal: 505,
      proteinG: 18,
      tags: ['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian'],
    },
    {
      mealTime: 'Lunch',
      title: 'Tandoori Chicken / Dal & Jowar Roti',
      items: ['2 jowar (sorghum) rotis', '120g grilled/tandoori chicken breast', '1 bowl light dal & green salad'],
      estimatedKcal: 520,
      proteinG: 36,
      tags: ['non_vegetarian'],
    },
    {
      mealTime: 'Evening Snack',
      title: 'Roasted Makhana & Seasonal Fruit',
      items: ['1 cup dry-roasted fox nuts (makhana) with turmeric & pinch of pepper', '1 small apple or pear'],
      estimatedKcal: 195,
      proteinG: 6,
      tags: ['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian'],
    },
    {
      mealTime: 'Dinner',
      title: 'Light Khichdi & Sautéed Bottle Gourd (Lauki)',
      items: ['1 bowl moong-dal & millet/rice khichdi', '1 cup lauki-tomato sabzi', 'Cucumber slices'],
      estimatedKcal: 410,
      proteinG: 15,
      tags: ['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian'],
    },
    {
      mealTime: 'Dinner',
      title: 'Paneer Bhurji & Multigrain Roti',
      items: ['80g low-fat paneer bhurji with bell pepper & onion', '2 multigrain/jowar rotis', 'Light green salad'],
      estimatedKcal: 445,
      proteinG: 24,
      tags: ['vegetarian', 'eggetarian', 'non_vegetarian'],
      contains: ['dairy'],
    },
  ],
  indian_mixed: [],
};
REGIONAL_MEALS.indian_mixed = [...REGIONAL_MEALS.south_indian, ...REGIONAL_MEALS.north_indian];

export function generatePersonalizedDietPlan(input: DietPlanInput): GeneratedDietPlan {
  const safeWeight = Math.max(30, Math.min(220, input.weightKg || 65));
  const safeHeight = Math.max(120, Math.min(230, input.heightCm || 168));
  const safeAge = Math.max(18, Math.min(100, input.age || 34));

  const actMult =
    input.activityLevel === 'sedentary'
      ? 1.2
      : input.activityLevel === 'light'
        ? 1.375
        : input.activityLevel === 'moderate'
          ? 1.55
          : 1.725;

  const bmr = 10 * safeWeight + 6.25 * safeHeight - 5 * safeAge + (input.sex === 'male' ? 5 : -161);
  const maintenance = Math.round(bmr * actMult);

  // Safe floor: avoid extreme calorie restrictions
  const minFloor = input.sex === 'male' ? 1600 : 1400;
  let targetCalories = maintenance;
  if (input.goal === 'healthy_weight_loss') targetCalories = Math.max(minFloor, maintenance - 350);
  else if (input.goal === 'muscle_support') targetCalories = maintenance + 200;
  targetCalories = Math.max(minFloor, targetCalories);

  const allergyLower = (input.allergies ?? '').toLowerCase();
  const condLower = (input.healthConditions ?? '').toLowerCase();
  const blockedAllergens = ['dairy', 'milk', 'lactose', 'gluten', 'wheat', 'peanut', 'egg', 'fish', 'soy'].filter((a) =>
    allergyLower.includes(a),
  );
  const normalizeAllergen = (word: string) =>
    word === 'milk' || word === 'lactose' ? 'dairy' : word === 'wheat' ? 'gluten' : word;
  const blockedSet = new Set(blockedAllergens.map(normalizeAllergen));

  const pool = REGIONAL_MEALS[input.regionStyle].filter((m) => {
    if (!m.tags.includes(input.preference)) return false;
    if (m.contains && m.contains.some((c) => blockedSet.has(c))) return false;
    return true;
  });

  const pick = (mealTime: MealOption['mealTime']): MealOption => {
    const options = pool.filter((m) => m.mealTime === mealTime);
    if (options.length > 0) return options[0];
    const fallback = REGIONAL_MEALS.indian_mixed.find(
      (m) => m.mealTime === mealTime && (!m.contains || !m.contains.some((c) => blockedSet.has(c))),
    );
    return (
      fallback ?? {
        mealTime,
        title: `Custom Balanced ${mealTime}`,
        items: ['Seasonal vegetables', 'Whole-grain/millet staple', 'Lentil or safe protein source'],
        estimatedKcal: mealTime === 'Evening Snack' ? 200 : 420,
        proteinG: 14,
        tags: [input.preference],
      }
    );
  };

  const chosen = [pick('Breakfast'), pick('Lunch'), pick('Evening Snack'), pick('Dinner')];
  const baseKcal = chosen.reduce((s, m) => s + m.estimatedKcal, 0);
  const scale = targetCalories / Math.max(1, baseKcal);
  const proteinG = Math.round((targetCalories * (input.goal === 'muscle_support' ? 0.25 : 0.21)) / 4);
  const fatG = Math.round((targetCalories * 0.27) / 9);
  const carbsG = Math.round((targetCalories - proteinG * 4 - fatG * 9) / 4);
  const fiberG = 30;

  const notes: string[] = [
    'All calorie and macro figures are approximate estimates derived from representative ICMR-NIN / IFCT-2017 cooked serving profiles.',
    `Safe energy floor applied (≥${minFloor} kcal/day) — extreme fasting or crash dieting is avoided.`,
  ];
  if (condLower.includes('diabetes') || input.goal === 'metabolic_balance') {
    notes.push('Metabolic tip: pair millets/whole grains with dal, greens, and salad to soften post-meal glucose spikes.');
  }
  if (condLower.includes('hypertension') || condLower.includes('blood pressure') || condLower.includes('bp')) {
    notes.push('Heart/BP tip: keep pickles, papad, and added salt low; use lemon, ginger, roasted cumin, and curry leaves for flavor.');
  }
  if (condLower.includes('kidney') || condLower.includes('renal')) {
    notes.push('Kidney notice: individualized potassium, phosphorus, protein, and fluid limits require a renal dietitian or nephrologist.');
  }
  if (blockedSet.size > 0) {
    notes.push(`Filtered out meals containing noted allergens: ${Array.from(blockedSet).join(', ')}. Verify packaged ingredients carefully.`);
  }

  const regionLabel =
    input.regionStyle === 'south_indian'
      ? 'South Indian'
      : input.regionStyle === 'north_indian'
        ? 'North Indian'
        : 'Mixed Indian';

  return {
    title: `${regionLabel} ${input.preference.replace('_', ' ')} Plan`,
    regionStyle: input.regionStyle,
    preference: input.preference,
    goal: input.goal,
    estimatedCalories: Math.round(targetCalories),
    proteinG,
    carbsG,
    fatG,
    fiberG,
    meals: chosen.map((m) => ({
      mealTime: m.mealTime,
      title: m.title,
      items: m.items,
      estimatedKcal: Math.round(m.estimatedKcal * scale),
      proteinG: Math.round(m.proteinG * scale),
    })),
    notes,
    allergiesAvoided: input.allergies?.trim() || 'None listed',
    conditionsConsidered: input.healthConditions?.trim() || 'None listed',
    estimationDisclaimer:
      'Estimated nutritional values only (representative cooked servings based on ICMR-NIN / IFCT-2017 patterns). Portion sizes and oils alter real values.',
  };
}
