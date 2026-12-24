import test from 'node:test';
import assert from 'node:assert/strict';
import { createLoader, request, userId } from './helpers/security.js';
import { calculateCalories } from '../src/lib/calories/calculate.js';

const loader = createLoader();
const validation = await loader.load('src/lib/api/validation.js');
const resources = await loader.load('src/lib/validation/resources.js');
const { apiError, ApiError } = await loader.load('src/lib/api/http.js');
const calculation = {
  personalInfo: { age: 30, weight: 70, height: 175, weightUnit: 'kg', heightUnit: 'cm', gender: 'male', activity: 'moderate', goal: 'maintain' },
  results: { calorieNeed: 2200, protein: 150, carbs: 250, fat: 70, calorieBurn: 300, deficitInfo: '' },
};
const invalid = callback => assert.throws(callback, error => error.status === 400);

test('JSON boundary rejects scalars, null, arrays and malformed JSON', async () => {
  for (const body of [null, [], false, 42, 'text']) await assert.rejects(validation.readJson(request(body)), error => error.status === 400);
  await assert.rejects(validation.readJson(new Request('https://app.example.com', { method: 'POST', body: '{' })), SyntaxError);
  assert.deepEqual(await validation.readJson(request({ key: 'value' })), { key: 'value' });
});

test('pagination rejects ambiguous or malformed values and preserves defaults and caps', () => {
  assert.deepEqual(validation.pagination(new URLSearchParams(), 20), { limit: 20, page: 1, skip: 0 });
  assert.deepEqual(validation.pagination(new URLSearchParams('page=3&limit=7'), 20), { limit: 7, page: 3, skip: 14 });
  assert.deepEqual(validation.pagination(new URLSearchParams('page=100001&limit=101'), 10), { limit: 100, page: 100000, skip: 9999900 });
  for (const query of ['page=0', 'page=-1', 'page=1.1', 'page=2tail', 'limit=', 'limit=Infinity', 'limit=1e3', 'page=1&page=2', 'limit=1&limit=2', 'page=9007199254740992']) {
    invalid(() => validation.pagination(new URLSearchParams(query), 20));
  }
  assert.deepEqual(validation.paginationInfo({ page: 3, limit: 7, skip: 14 }, 20, 6), { currentPage: 3, totalPages: 3, totalCount: 20, hasMore: false });
});

test('ObjectIds require exactly 24 hexadecimal characters', () => {
  assert.equal(validation.objectId(userId, 'note'), userId);
  for (const value of [null, 123, [userId], { $ne: null }, 'abcdefghijkl', 'x'.repeat(24), ' ' + userId]) invalid(() => validation.objectId(value, 'note'));
});

test('numeric validation preserves decimal strings but rejects unsafe coercions', () => {
  assert.equal(validation.number('70.5', 'weight'), 70.5);
  for (const value of [null, false, [], {}, '', ' ', '0x10', Infinity, NaN, 'NaN']) invalid(() => validation.number(value, 'weight'));
  invalid(() => validation.number(2.5, 'sets', { integer: true }));
  invalid(() => validation.number(-1, 'weight', { min: 0 }));
});

test('workout validation calculates duration and checks dates, enums and nested exercises', () => {
  const body = { name: '  Workout  ', primaryMuscleGroup: 'chest', startTime: '2026-01-01T12:00:00Z', endTime: '2026-01-01T12:30:00Z' };
  const workout = resources.workoutInput(body);
  assert.equal(workout.name, 'Workout');
  assert.equal(workout.duration, 30);
  assert.equal(workout.completed, true);
  assert.deepEqual(workout.exercises, []);
  for (const patch of [
    { name: ' ' }, { primaryMuscleGroup: 'unknown' }, { startTime: 'bad' }, { startTime: '2026-02-30T12:00:00Z' }, { startTime: null },
    { endTime: body.startTime }, { endTime: '2026-01-01T11:00:00Z' }, { endTime: '2026-01-01T12:00:10Z' },
    { caloriesBurned: -1 }, { caloriesBurned: true }, { completed: 'false' }, { exercises: {} },
    { exercises: [{ exerciseId: 'x', title: 'Push up', category: 'chest', sets: -1 }] },
    { exercises: [{ exerciseId: 'x', title: 'Push up', category: 'chest', sets: 1.5 }] },
  ]) invalid(() => resources.workoutInput({ ...body, ...patch }));
});

test('calorie validation preserves legacy fields and validates nested replacement objects', () => {
  const body = resources.calorieInput(calculation);
  assert.deepEqual(body.results, calculateCalories(calculation.personalInfo));
  assert.equal(body.personalInfo.weightUnit, 'kg');
  assert.equal(resources.calorieInput({ ...calculation, personalInfo: { ...calculation.personalInfo, weight: '70.5' } }).personalInfo.weight, 70.5);
  for (const bad of [
    {}, { ...calculation, personalInfo: [] }, { ...calculation, results: null },
    { ...calculation, personalInfo: { ...calculation.personalInfo, age: 121 } },
    { ...calculation, personalInfo: { ...calculation.personalInfo, weightUnit: 'stones' } },
    { ...calculation, results: { ...calculation.results, calorieNeed: null } },
    { ...calculation, results: { ...calculation.results, protein: false } },
  ]) invalid(() => resources.calorieInput(bad));
  assert.deepEqual(resources.calorieInput({ notes: 'Updated', userId: 'injected' }, true), { notes: 'Updated' });
  invalid(() => resources.calorieInput({ userId: 'injected' }, true));
  invalid(() => resources.calorieInput({ personalInfo: { weight: 80 } }, true));
  invalid(() => resources.calorieInput({ date: 'invalid' }, true));
});

test('note validation checks tags and attachments while preserving media and existing attachment identity', () => {
  const attachment = { _id: userId, fileName: 'notes.txt', fileType: 'text/plain', fileSize: 5, fileData: 'aGVsbG8=', uploadedAt: '2026-01-01T00:00:00Z' };
  const note = resources.noteInput({ title: 'Title', content: '  Content  ', tags: [' tag '], attachments: [attachment] });
  assert.equal(note.content, '  Content  ');
  assert.deepEqual(note.tags, ['tag']);
  assert.equal(note.attachments[0]._id, userId);
  assert.equal(note.attachments[0].uploadedAt.getTime(), new Date(attachment.uploadedAt).getTime());
  for (const patch of [{ tags: 'tag' }, { tags: [{}] }, { tags: ['a'.repeat(51)] }, { attachments: {} }, { attachments: [null] }, { attachments: [{ ...attachment, fileSize: -1 }] }, { attachments: [{ ...attachment, _id: 'bad' }] }]) {
    invalid(() => resources.noteInput({ title: 'Title', content: 'Content', ...patch }));
  }
});

test('favorite fields require non-empty strings and preserve application exercise IDs', () => {
  const body = { exerciseId: 'push-up', title: 'Push up', category: 'chest', path: '/features/workout', embedUrl: 'https://www.youtube.com/embed/example' };
  assert.deepEqual(resources.favoriteInput({ ...body, userId: 'ignored' }), body);
  for (const field of Object.keys(body)) {
    invalid(() => resources.favoriteInput({ ...body, [field]: { $ne: null } }));
    invalid(() => resources.favoriteInput({ ...body, [field]: ' ' }));
  }
});

test('error handling distinguishes client failures, database outages and unexpected failures without leaking values', async t => {
  const logs = [];
  t.mock.method(console, 'error', (...args) => logs.push(JSON.stringify(args)));
  const cases = [
    [new ApiError(404, 'Not found'), 404], [new SyntaxError('private-value'), 400],
    [Object.assign(new Error('private-value'), { name: 'ValidationError' }), 400],
    [Object.assign(new Error('private-value'), { name: 'CastError' }), 400],
    [Object.assign(new Error('private-value'), { code: 11000 }), 409],
    [Object.assign(new Error('private-value'), { code: 'DB_UNAVAILABLE' }), 503],
    [Object.assign(new Error('private-value'), { name: 'MongoNetworkError' }), 503],
    [Object.assign(new Error('private-value buffering timed out after 10000ms'), { name: 'MongooseError' }), 503],
    [new Error('private-value'), 500],
  ];
  for (const [error, status] of cases) {
    const response = apiError(error, 'Operation failed');
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.ok(!(await response.text()).includes('private-value'));
  }
  assert.ok(!logs.join(' ').includes('private-value'));
});
