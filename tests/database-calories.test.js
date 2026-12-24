import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCalories } from '../src/lib/calories/calculate.js';
import CalorieCalculation from '../src/lib/db/models/CalorieCalculation.js';
import { backendFixture, calculation, workout } from './helpers/backend.js';
import { request, userId, otherId } from './helpers/security.js';

const info = calculation.personalInfo;

test('planner arithmetic uses kg/cm once and exact imperial conversions', () => {
  const metric = calculateCalories(info);
  assert.equal(metric.bmr, 1649);
  assert.equal(metric.tdee, 2556);
  assert.equal(metric.activityCalories, 907);
  assert.equal(metric.maintenanceCalories, metric.tdee);
  assert.equal(metric.calorieBurn, metric.activityCalories);
  const imperial = { ...info, weight: 70 / 0.45359237, weightUnit: 'lb', height: 175 / 2.54, heightUnit: 'inch' };
  assert.deepEqual(calculateCalories(imperial), metric);
  assert.deepEqual(calculateCalories({ ...imperial, heightUnit: 'ft/in' }), metric);
});

test('goal adjustments retain existing policy and whole macros stay within the calorie budget', () => {
  const maintain = calculateCalories(info);
  assert.equal(calculateCalories({ ...info, goal: 'cut' }).calorieNeed, maintain.calorieNeed - 500);
  assert.equal(calculateCalories({ ...info, goal: 'bulk' }).calorieNeed, maintain.calorieNeed + 300);
  const minimum = calculateCalories({ ...info, gender: 'female', weight: 50, height: 150, goal: 'cut', activity: 'sedentary' });
  assert.equal(minimum.calorieNeed, 1200);
  for (const goal of ['cut', 'bulk', 'maintain']) {
    for (const activity of ['sedentary', 'light', 'moderate', 'very_active', 'extremely_active']) {
      const result = calculateCalories({ ...info, goal, activity });
      const total = result.protein * 4 + result.carbs * 4 + result.fat * 9;
      assert.ok(total <= result.calorieNeed);
      assert.ok(result.calorieNeed - total < 4);
    }
  }
});

test('invalid or non-finite measurement combinations do not produce persisted results', () => {
  for (const patch of [{ weight: Infinity }, { height: NaN }, { age: 121 }, { gender: 'unknown' }, { weight: 1, height: 1, age: 120 }]) {
    assert.throws(() => calculateCalories({ ...info, ...patch }));
  }
});

test('new calculations ignore fabricated client results while preserving original unit inputs', async () => {
  const f = backendFixture();
  const { POST } = await f.loader.load('src/app/api/calories/route.js');
  const personalInfo = { ...info, weight: 70 / 0.45359237, weightUnit: 'lb', height: 175 / 2.54, heightUnit: 'inch' };
  const response = await POST(request({ personalInfo, results: { calorieNeed: 1, protein: 999, carbs: 999, fat: 999, bmr: 1 } }));
  assert.equal(response.status, 201);
  const stored = f.repositories.CalorieCalculation.records[0];
  assert.deepEqual(stored.personalInfo, personalInfo);
  assert.deepEqual(stored.results, calculateCalories(personalInfo));
  assert.equal(f.repositories.UserActivity.records[0].metadata.calorieNeed, stored.results.calorieNeed);
});

test('new measurements are enough to compute results; metadata-only edits preserve legacy values', async () => {
  const f = backendFixture();
  const { POST } = await f.loader.load('src/app/api/calories/route.js');
  assert.equal((await POST(request({ personalInfo: info }))).status, 201);
  const legacy = f.repositories.CalorieCalculation.records[0];
  legacy.results = { calorieNeed: 1700, calorieBurn: 2000, protein: 90, carbs: 200, fat: 60 };
  const before = structuredClone(legacy.results);
  const { PUT } = await f.loader.load('src/app/api/calories/[id]/route.js');
  assert.equal((await PUT(request({ notes: 'Legacy note' }), { params: Promise.resolve({ id: legacy._id }) })).status, 200);
  assert.deepEqual(legacy.results, before);
  const hydrated = CalorieCalculation.hydrate({ _id: userId, userId, personalInfo: info, results: before });
  assert.equal(hydrated.results.bmr, 0);
  assert.equal(hydrated.results.tdee, 0);
  assert.equal(hydrated.results.activityCalories, 0);
  assert.equal(hydrated.results.maintenanceCalories, 0);
  assert.equal(hydrated.results.deficitInfo, '');
  assert.equal(before.bmr, undefined);
});

test('results-only updates recompute against owned stored inputs and reject concurrent measurement changes', async () => {
  const f = backendFixture();
  f.repositories.CalorieCalculation.records.push({ _id: userId, userId, personalInfo: structuredClone(info), results: calculation.results });
  const { PUT } = await f.loader.load('src/app/api/calories/[id]/route.js');
  const params = { params: Promise.resolve({ id: userId }) };
  assert.equal((await PUT(request({ results: calculation.results }), params)).status, 200);
  assert.deepEqual(f.repositories.CalorieCalculation.records[0].results, calculateCalories(info));
  const update = f.repositories.CalorieCalculation.findOneAndUpdate;
  f.repositories.CalorieCalculation.findOneAndUpdate = (...args) => {
    f.repositories.CalorieCalculation.records[0].personalInfo.weight = 80;
    return update(...args);
  };
  assert.equal((await PUT(request({ results: calculation.results }), params)).status, 409);
  assert.equal((await PUT(request({ results: calculation.results }), { params: Promise.resolve({ id: otherId }) })).status, 404);
});

test('supplied exercises survive API creation and schema serialization; summary sessions remain empty', async () => {
  const f = backendFixture();
  const { POST } = await f.loader.load('src/app/api/workouts/route.js');
  const exercise = { exerciseId: 'bench-press', title: 'Bench press', category: 'chest', sets: 3, reps: 10, weight: 50, weightUnit: 'kg' };
  const response = await POST(request({ ...workout, exercises: [exercise] }));
  assert.equal(response.status, 201);
  assert.equal((await response.json()).workout.exercises[0].exerciseId, exercise.exerciseId);
  assert.equal(f.repositories.UserActivity.records[0].metadata.exerciseCount, 1);
  assert.equal((await POST(request(workout))).status, 201);
  assert.deepEqual(f.repositories.WorkoutSession.records[1].exercises, []);
});



test('an explicitly incomplete session does not emit a workout-completed event', async () => {
  const f = backendFixture();
  const { POST } = await f.loader.load('src/app/api/workouts/route.js');
  assert.equal((await POST(request({ ...workout, completed: false }))).status, 201);
  assert.equal(f.repositories.WorkoutSession.records[0].completed, false);
  assert.equal(f.repositories.UserActivity.records.length, 0);
});
