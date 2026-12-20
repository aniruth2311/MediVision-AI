import assert from 'node:assert/strict';
import test from 'node:test';
import { generatePersonalizedDietPlan, generatePersonalizedExercisePlan } from './wellnessPlans.js';

test('exercise recommender filters toward seated options for mobility restriction', () => {
  const plan = generatePersonalizedExercisePlan({
    goal: 'mobility',
    fitnessLevel: 'beginner',
    equipment: 'none',
    mobilityRestrictions: 'seated only wheelchair',
    minutesPerSession: 20,
    daysPerWeek: 4,
  });
  assert.ok(plan.exercises.length > 0);
  assert.ok(plan.safetyBanner);
  assert.ok(plan.exercises.some((e) => e.name.toLowerCase().includes('seated') || e.name.toLowerCase().includes('breathing')));
});

test('diet planner enforces safe calorie floor and supports South/North Indian cuisines', () => {
  const south = generatePersonalizedDietPlan({
    sex: 'female',
    age: 35,
    heightCm: 155,
    weightKg: 48,
    activityLevel: 'sedentary',
    regionStyle: 'south_indian',
    preference: 'vegan',
    goal: 'healthy_weight_loss',
    allergies: 'dairy, gluten',
    healthConditions: 'diabetes',
  });
  assert.ok(south.estimatedCalories >= 1400);
  assert.equal(south.meals.length, 4);
  assert.ok(south.notes.some((n) => n.toLowerCase().includes('diabetes') || n.toLowerCase().includes('metabolic')));

  const north = generatePersonalizedDietPlan({
    sex: 'male',
    age: 30,
    heightCm: 175,
    weightKg: 65,
    activityLevel: 'sedentary',
    regionStyle: 'north_indian',
    preference: 'vegetarian',
    goal: 'healthy_weight_loss',
  });
  assert.ok(north.estimatedCalories >= 1600);
  assert.ok(north.title.includes('North Indian'));
});
