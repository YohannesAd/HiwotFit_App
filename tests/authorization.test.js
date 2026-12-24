import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import { createLoader, memoryRepository, request, userId, otherId } from './helpers/security.js';

const resourceId = '507f1f77bcf86cd799439013';
function fixture(authenticated = true) {
  const user = { _id: userId, id: userId, email: 'member@example.com', name: 'Member', username: 'member', favoriteExercises: [] };
  const repositories = Object.fromEntries(['Note', 'CalorieCalculation', 'UserActivity', 'WorkoutSession', 'User'].map(name => [name, memoryRepository(name === 'User' ? [user] : [])]));
  const overrides = Object.fromEntries(Object.entries(repositories).map(([name, repository]) => ['@/lib/db/models/' + name, { default: repository }]));
  overrides['@/lib/auth/jwt'] = { getCurrentUser: async () => authenticated ? user : null };
  overrides['@/lib/auth/auth'] = { verifyAuth: async () => authenticated ? { isAuthenticated: true, userId, user } : { isAuthenticated: false } };
  let connections = 0;
  overrides['@/lib/db/connect'] = { default: async () => { connections++; } };
  return { repositories, loader: createLoader(overrides), connections: () => connections };
}

test('every protected API method rejects unauthenticated access before persistence', async () => {
  const publicRoutes = new Set(['contact', 'auth/login', 'auth/logout', 'auth/register', 'auth/reset-password/request', 'auth/reset-password/verify', 'auth/reset-password/reset']);
  const apiRoot = new URL('../src/app/api/', import.meta.url);
  const entries = await readdir(apiRoot, { recursive: true });
  let checked = 0;
  for (const entry of entries) {
    if (!entry.replaceAll('\\', '/').endsWith('/route.js')) continue;
    const normalized = entry.replaceAll('\\', '/');
    const routeName = normalized.slice(0, -'/route.js'.length);
    if (publicRoutes.has(routeName) || routeName === 'auth/user') continue;
    const source = await readFile(new URL(normalized, apiRoot), 'utf8');
    const fixtureData = fixture(false);
    const route = await fixtureData.loader.load('src/app/api/' + normalized);
    for (const [, method] of source.matchAll(/export async function (GET|POST|PUT|DELETE|PATCH)\(/g)) {
      const response = await route[method](request({}), { params: Promise.resolve({ id: resourceId }) });
      assert.equal(response.status, 401, method + ' /api/' + routeName);
      checked++;
    }
    assert.equal(fixtureData.connections(), 0);
    for (const repository of Object.values(fixtureData.repositories)) assert.equal(repository.calls.length, 0);
  }
  assert.ok(checked >= 18, 'Route inventory must cover every protected handler');
});

test('notes and calorie detail routes conceal other users records for read, update and delete', async () => {
  for (const [routeName, model, body] of [
    ['notes', 'Note', { title: 'Updated note', content: 'A note', userId }],
    ['calories', 'CalorieCalculation', { notes: 'Updated', userId }],
  ]) {
    const { loader, repositories } = fixture();
    const repository = repositories[model];
    repository.records.push({ _id: resourceId, userId: otherId, isArchived: false, content: 'Private' });
    const route = await loader.load('src/app/api/' + routeName + '/[id]/route.js');
    const params = { params: Promise.resolve({ id: resourceId }) };
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const response = await route[method](request(body), params);
      assert.equal(response.status, 404, method + ' ' + routeName);
    }
    assert.equal(repository.records.length, 1);
    assert.equal(repository.records[0].content, 'Private');
    for (const call of repository.calls) assert.equal(call.query.userId, userId);
  }
});

test('calorie updates cannot transfer ownership or inject dotted fields and operators', async () => {
  const { loader, repositories } = fixture();
  const repository = repositories.CalorieCalculation;
  repository.records.push({ _id: resourceId, userId, notes: 'Original' });
  const route = await loader.load('src/app/api/calories/[id]/route.js');
  const params = { params: Promise.resolve({ id: resourceId }) };
  for (const malicious of [{ userId: otherId }, { _id: otherId }, { 'userId.value': otherId }, { $unset: { userId: 1 } }]) {
    assert.equal((await route.PUT(request(malicious), params)).status, 400);
  }
  assert.equal((await route.PUT(request({ notes: 'Updated', userId: otherId, _id: otherId }), params)).status, 200);
  assert.equal(repository.records[0].userId, userId);
  assert.equal(repository.records[0]._id, resourceId);
  assert.equal(repository.records[0].notes, 'Updated');
  assert.equal(repository.calls.at(-1).options.runValidators, true);
  for (const method of ['GET', 'PUT', 'DELETE']) {
    assert.equal((await route[method](request({ notes: 'Updated' }), { params: Promise.resolve({ id: 'invalid' }) })).status, 400);
  }
});

test('collection reads scope records and counts to the session owner, ignoring supplied user IDs', async () => {
  for (const [routeName, model] of [['notes', 'Note'], ['calories', 'CalorieCalculation'], ['activities', 'UserActivity'], ['workouts', 'WorkoutSession']]) {
    const { loader, repositories } = fixture();
    const repository = repositories[model];
    repository.records.push({ _id: resourceId, userId, isArchived: false });
    repository.records.push({ _id: otherId, userId: otherId, isArchived: false });
    const { GET } = await loader.load('src/app/api/' + routeName + '/route.js');
    const response = await GET(new Request('https://app.example.com/api/' + routeName + '?userId=' + otherId));
    assert.equal(response.status, 200);
    const data = await response.json();
    const records = Array.isArray(data) ? data : data.activities || data.workouts;
    assert.equal(records.length, 1, routeName);
    for (const call of repository.calls) assert.equal(String(call.query.userId), userId);
  }
});

test('favorites and stats use the session owner for user lookups and aggregates', async () => {
  const { loader, repositories } = fixture();
  const favorites = await loader.load('src/app/api/favorites/route.js');
  assert.equal((await favorites.GET(request({ userId: otherId }))).status, 200);
  const individual = await loader.load('src/app/api/favorites/[id]/route.js');
  assert.equal((await individual.DELETE(request({ userId: otherId }), { params: Promise.resolve({ id: 'not-owned' }) })).status, 404);
  const stats = await loader.load('src/app/api/stats/route.js');
  assert.equal((await stats.GET()).status, 200);
  for (const call of repositories.User.calls) assert.equal(call.id || call.query._id, userId);
  for (const call of repositories.WorkoutSession.calls) {
    if (call.method === 'aggregate') assert.equal(String(call.pipeline[0].$match.userId), userId);
    else assert.equal(String(call.query.userId), userId);
  }
});

test('resource creation ignores client-supplied ownership', async () => {
  for (const [routeName, model, body] of [
    ['notes', 'Note', { title: 'A note', content: 'Content' }],
    ['calories', 'CalorieCalculation', { personalInfo: { age: 30, weight: 70, height: 175, weightUnit: 'kg', heightUnit: 'cm', gender: 'male', activity: 'moderate', goal: 'maintain' }, results: { calorieNeed: 2000, protein: 150, carbs: 250, fat: 70 } }],
    ['workouts', 'WorkoutSession', { name: 'Workout', primaryMuscleGroup: 'chest', startTime: '2026-01-01T12:00:00Z', endTime: '2026-01-01T12:30:00Z' }],
  ]) {
    const { loader, repositories } = fixture();
    const { POST } = await loader.load('src/app/api/' + routeName + '/route.js');
    assert.equal((await POST(request({ ...body, userId: otherId }))).status, 201);
    const created = repositories[model].calls.find(call => call.method === 'create');
    assert.equal(String(created.data.userId), userId);
    for (const activity of repositories.UserActivity.calls) assert.equal(activity.data.userId, userId);
  }
});

test('diagnostic and disabled legacy auth endpoints have been removed', async () => {
  for (const path of ['debug/workouts/route.js', 'test-db/route.js', 'auth/[...nextauth]/route.js', 'auth/[...nextauth]/route.js.new']) {
    await assert.rejects(access(new URL('../src/app/api/' + path, import.meta.url)), { code: 'ENOENT' });
  }
});


test('favorite additions mutate only the account selected by the session', async () => {
  const { loader, repositories } = fixture();
  const owner = repositories.User.records[0];
  const route = await loader.load('src/app/api/favorites/route.js');
  const response = await route.POST(request({
    userId: otherId, exerciseId: 'push-up', title: 'Push up', category: 'chest',
    path: '/features/workout/push-up', embedUrl: 'https://www.youtube.com/embed/example',
  }));
  assert.equal(response.status, 200);
  assert.equal(repositories.User.calls[0].query._id, userId);
  assert.ok(repositories.User.calls[0].changes.$push.favoriteExercises);
  assert.equal(owner.favoriteExercises.length, 1);
  assert.equal(repositories.UserActivity.calls[0].data.userId, userId);
});
