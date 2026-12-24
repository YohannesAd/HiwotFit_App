import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../src/lib/db/models/User.js';
import Note from '../src/lib/db/models/Note.js';
import WorkoutSession from '../src/lib/db/models/WorkoutSession.js';
import CalorieCalculation from '../src/lib/db/models/CalorieCalculation.js';
import UserActivity from '../src/lib/db/models/UserActivity.js';
import { ACTIVITY_TYPES, MUSCLE_GROUPS, CALORIE_CHOICES } from '../src/lib/domain/constants.js';
import { createLoader, userId } from './helpers/security.js';
import { calculation, workout, favorite } from './helpers/backend.js';

const validWorkout = () => ({ ...workout, userId, duration: 30 });

test('Mongoose schemas reject negative or non-finite workout metrics and reversed dates', async () => {
  await new WorkoutSession(validWorkout()).validate();
  for (const patch of [
    { caloriesBurned: -1 }, { caloriesBurned: Infinity }, { duration: Infinity },
    { endTime: '2026-01-01T11:00:00Z' },
    { exercises: [{ ...favorite, sets: -1 }] }, { exercises: [{ ...favorite, reps: 1.5 }] },
    { exercises: [{ ...favorite, weight: Infinity }] }, { exercises: [{ ...favorite, duration: -1 }] },
  ]) await assert.rejects(new WorkoutSession({ ...validWorkout(), ...patch }).validate(), { name: 'ValidationError' });
});

test('calculation and attachment schemas enforce finite numbers and non-negative whole sizes', async () => {
  await new CalorieCalculation({ ...calculation, userId }).validate();
  await assert.rejects(new CalorieCalculation({ ...calculation, userId, results: { ...calculation.results, calorieNeed: Infinity } }).validate(), { name: 'ValidationError' });
  const attachment = { fileName: 'a.txt', fileType: 'text/plain', fileSize: 1, fileData: 'YQ==' };
  for (const fileSize of [-1, 0.5, Infinity]) await assert.rejects(new Note({ userId, title: 'Note', content: 'Text', attachments: [{ ...attachment, fileSize }] }).validate(), { name: 'ValidationError' });
});

test('API and schema enum definitions agree, and standard email aliases and long TLDs remain valid', async () => {
  assert.deepEqual(WorkoutSession.schema.path('primaryMuscleGroup').enumValues, MUSCLE_GROUPS);
  assert.deepEqual(UserActivity.schema.path('activityType').enumValues, ACTIVITY_TYPES);
  for (const [field, expected] of Object.entries(CALORIE_CHOICES)) assert.deepEqual(CalorieCalculation.schema.path('personalInfo.' + field).enumValues, expected);
  const user = new User({ username: 'member', name: 'Member', email: 'member+fitness@example.fitness', password: 'existing-hash' });
  await user.validate();
  assert.equal(user.email, 'member+fitness@example.fitness');
});

test('atomic favorites pass ownership predicates, narrow projections and validators through real Mongoose casting', async t => {
  const calls = [];
  const events = [];
  t.mock.method(User.collection, 'findOneAndUpdate', async (query, changes, options) => {
    calls.push({ query, changes, options });
    return { _id: userId, favoriteExercises: [favorite] };
  });
  const service = await createLoader({
    '@/lib/db/models/User': { default: User },
    '@/lib/services/activities': { recordActivity: async (id, event) => { events.push({ id, event }); } },
  }).load('src/lib/services/favorites.js');
  assert.equal((await service.addFavorite(userId, favorite)).favorite.exerciseId, favorite.exerciseId);
  assert.equal(calls[0].query._id.toString(), userId);
  assert.deepEqual(calls[0].query['favoriteExercises.exerciseId'], { $ne: favorite.exerciseId });
  assert.equal(calls[0].changes.$push.favoriteExercises.exerciseId, favorite.exerciseId);
  assert.equal(calls[0].options.returnDocument, 'after');
  assert.equal(calls[0].options.runValidators, true);
  assert.deepEqual(calls[0].options.projection, { favoriteExercises: { $elemMatch: { exerciseId: favorite.exerciseId } } });
  await service.removeFavorite(userId, favorite.exerciseId);
  assert.equal(calls[1].query._id.toString(), userId);
  assert.deepEqual(calls[1].changes.$pull.favoriteExercises, { exerciseId: favorite.exerciseId });
  assert.equal(calls[1].options.returnDocument, 'before');
  assert.deepEqual(calls[1].options.projection, { favoriteExercises: { $elemMatch: { exerciseId: favorite.exerciseId } } });
  assert.equal(events.length, 2);
  assert.ok(events.every(event => event.id === userId));
});

test('schema-rejected favorite updates never reach the collection driver', async t => {
  let writes = 0;
  t.mock.method(User.collection, 'findOneAndUpdate', async () => { writes++; return null; });
  const service = await createLoader({
    '@/lib/db/models/User': { default: User },
    '@/lib/services/activities': { recordActivity: async () => {} },
  }).load('src/lib/services/favorites.js');
  await assert.rejects(service.addFavorite(userId, { exerciseId: 'x' }), { name: 'ValidationError' });
  assert.equal(writes, 0);
});

test('existing owner/date and activity indexes remain declared without migrations', () => {
  const indexes = model => model.schema.indexes().map(([keys]) => keys);
  assert.ok(indexes(Note).some(keys => keys.userId === 1 && keys.isArchived === 1 && keys.createdAt === -1));
  assert.ok(indexes(WorkoutSession).some(keys => keys.userId === 1 && keys.createdAt === -1));
  assert.ok(indexes(UserActivity).some(keys => keys.userId === 1 && keys.activityType === 1 && keys.createdAt === -1));
  // No new index is silently introduced on an existing collection.
  assert.deepEqual(indexes(CalorieCalculation), []);
});


test('legacy calculation responses retain model defaults without changing stored records', async t => {
  const stored = { _id: userId, userId, personalInfo: calculation.personalInfo, results: { calorieNeed: 2200, protein: 150, carbs: 250, fat: 70 }, date: new Date() };
  t.mock.method(CalorieCalculation.collection, 'find', () => ({ toArray: async () => [structuredClone(stored)] }));
  const { GET } = await createLoader({
    '@/lib/db/models/CalorieCalculation': { default: CalorieCalculation },
    '@/lib/auth/jwt': { getCurrentUser: async () => ({ id: userId }) },
    '@/lib/services/activities': { recordActivity: async () => {} },
  }).load('src/app/api/calories/route.js');
  const response = await GET();
  assert.equal(response.status, 200);
  const [data] = await response.json();
  assert.equal(data.results.maintenanceCalories, 0);
  assert.equal(data.results.activityCalories, 0);
  assert.equal(data.results.calorieBurn, 0);
  assert.equal(data.notes, '');
  assert.equal(stored.results.maintenanceCalories, undefined);
});
