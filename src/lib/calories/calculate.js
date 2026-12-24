import { CALORIE_CHOICES } from '../domain/constants.js';

// One implementation for the existing planner and server writes. Keep input
// measurements in their original units; convert only for the calculation.
export function calculateCalories(info) {
  for (const field of ['age', 'weight', 'height']) {
    if (!Number.isFinite(info[field]) || info[field] < 1) throw new Error('Invalid measurement');
  }
  if (info.age > 120) throw new Error('Invalid age');
  for (const [field, choices] of Object.entries(CALORIE_CHOICES)) {
    if (!choices.includes(info[field])) throw new Error('Invalid calculation option');
  }
  const weightKg = info.weightUnit === 'lb' ? info.weight * 0.45359237 : info.weight;
  // The existing form sends feet/inches as TOTAL inches, never decimal feet.
  const heightCm = info.heightUnit === 'cm' ? info.height : info.height * 2.54;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * info.age + (info.gender === 'male' ? 5 : -161);
  const factors = { sedentary: 1.2, light: 1.375, moderate: 1.55, very_active: 1.725, extremely_active: 1.9 };
  const tdee = bmr * factors[info.activity];
  let adjustment = 0;
  let deficitInfo = 'maintenance calories';
  if (info.goal === 'cut') {
    adjustment = -500;
    deficitInfo = 'moderate deficit (1 lb/week)';
    const minimum = info.gender === 'male' ? 1500 : 1200;
    if (tdee + adjustment < minimum) {
      adjustment = minimum - tdee;
      deficitInfo = 'conservative deficit (adjusted for safety)';
    }
  } else if (info.goal === 'bulk') {
    adjustment = 300;
    deficitInfo = 'lean bulk surplus';
  }
  const calorieNeed = Math.round(tdee + adjustment);
  const protein = Math.round(weightKg * (info.goal === 'cut' ? 1.6 : info.goal === 'bulk' ? 1.4 : 1.2));
  const fat = Math.max(Math.round(weightKg * (info.goal === 'bulk' ? 1.2 : 1)), Math.ceil(calorieNeed * 0.2 / 9));
  const remaining = calorieNeed - protein * 4 - fat * 9;
  if (bmr <= 0 || calorieNeed <= 0 || remaining < 0) throw new Error('Invalid measurement combination');
  // Rounding up could previously exceed the calorie budget; repeating round()
  // did not fix it. Round down only when the rounded carbohydrate total exceeds it.
  let carbs = Math.round(remaining / 4);
  if (carbs * 4 > remaining) carbs = Math.floor(remaining / 4);
  const results = {
    calorieNeed, maintenanceCalories: Math.round(tdee), activityCalories: Math.round(tdee - bmr),
    bmr: Math.round(bmr), tdee: Math.round(tdee), protein, carbs, fat, deficitInfo,
    calorieBurn: Math.round(tdee - bmr), // Retained API/database alias.
  };
  if (Object.values(results).some(value => typeof value === 'number' && !Number.isFinite(value))) throw new Error('Invalid result');
  return results;
}
