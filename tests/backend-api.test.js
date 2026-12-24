import test from 'node:test';
import assert from 'node:assert/strict';
import { createLoader, request, userId, otherId } from './helpers/security.js';
import { backendFixture, calculation, workout, favorite } from './helpers/backend.js';

const routes = [
  'notes', 'notes/[id]', 'workouts', 'calories', 'calories/[id]', 'favorites', 'contact',
  'auth/login', 'auth/register', 'auth/profile', 'auth/reset-password/request',
  'auth/reset-password/verify', 'auth/reset-password/reset',
];

test('all JSON mutation endpoints reject non-object bodies and malformed JSON without persistence', async () => {
  for (const path of routes) {
    const f = backendFixture();
    const route = await f.loader.load('src/app/api/' + path + '/route.js');
    const handler = route.POST || route.PUT;
    const params = { params: Promise.resolve({ id: userId }) };
    for (const body of [null, [], false, 42, 'text']) {
      const response = await handler(request(body), params);
      assert.equal(response.status, 400, path + ' ' + JSON.stringify(body));
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.deepEqual(Object.keys(await response.json()), ['error']);
    }
    const malformed = new Request('https://app.example.com', { method: 'POST', body: '{' });
    assert.equal((await handler(malformed, params)).status, 400, path);
    assert.equal(f.connections(), 0, path);
    assert.equal(f.messages.length, 0, path);
    for (const repository of Object.values(f.repositories)) assert.equal(repository.calls.length, 0, path);
  }
});

test('invalid pagination and activity filters are rejected before issuing resource queries', async () => {
  for (const path of ['activities', 'workouts']) {
    const f = backendFixture();
    const { GET } = await f.loader.load('src/app/api/' + path + '/route.js');
    for (const query of ['limit=-1', 'page=0', 'limit=10junk', 'page=1&page=2']) {
      assert.equal((await GET(new Request('https://app.example.com/api/' + path + '?' + query))).status, 400);
    }
    if (path === 'activities') {
      for (const query of ['type=unknown', 'type=', 'type=favorite_added&type=favorite_removed']) {
        assert.equal((await GET(new Request('https://app.example.com/api/activities?' + query))).status, 400);
      }
    }
    assert.equal(f.connections(), 0);
  }
});

test('workout pagination preserves response metadata, stable ordering, limits and ownership', async () => {
  const f = backendFixture();
  for (let i = 0; i < 25; i++) f.repositories.WorkoutSession.records.push({ _id: String(i).padStart(24, '0'), userId, createdAt: new Date('2026-01-01'), name: 'Workout ' + i });
  f.repositories.WorkoutSession.records.push({ _id: otherId, userId: otherId, name: 'Private' });
  const { GET } = await f.loader.load('src/app/api/workouts/route.js');
  const response = await GET(new Request('https://app.example.com/api/workouts?page=2&limit=10'));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.workouts.length, 10);
  assert.equal(data.workouts[0].name, 'Workout 14');
  assert.equal(data.workouts.at(-1).name, 'Workout 5');
  assert.deepEqual(data.pagination, { currentPage: 2, totalPages: 3, totalCount: 25, hasMore: true });
  const last = await (await GET(new Request('https://app.example.com/api/workouts?page=4&limit=10'))).json();
  assert.equal(last.workouts.length, 0);
  assert.equal(last.pagination.hasMore, false);
});

test('invalid nested workout, calculation and note fields never reach MongoDB', async () => {
  for (const [path, bodies] of [
    ['workouts', [{ ...workout, startTime: 'invalid' }, { ...workout, exercises: [{}] }, { ...workout, caloriesBurned: -1 }]],
    ['calories', [{ ...calculation, results: [] }, { ...calculation, personalInfo: { ...calculation.personalInfo, age: 121 } }]],
    ['notes', [{ title: 'Note', content: 'Content', tags: {} }, { title: 'Note', content: 'Content', attachments: [{ fileSize: -1 }] }]],
  ]) {
    const f = backendFixture();
    const { POST } = await f.loader.load('src/app/api/' + path + '/route.js');
    for (const body of bodies) assert.equal((await POST(request(body))).status, 400, path);
    assert.equal(f.connections(), 0, path);
  }
});

test('a secondary feed failure does not turn a saved workout or calculation into a failed request', async t => {
  const logs = [];
  t.mock.method(console, 'error', (...args) => logs.push(JSON.stringify(args)));
  for (const [path, model, body] of [['workouts', 'WorkoutSession', workout], ['calories', 'CalorieCalculation', calculation]]) {
    const f = backendFixture();
    f.repositories.UserActivity.create = async () => { throw new Error('private-feed-details'); };
    const { POST } = await f.loader.load('src/app/api/' + path + '/route.js');
    const response = await POST(request(body));
    assert.equal(response.status, 201);
    assert.equal(f.repositories[model].records.length, 1);
    assert.ok((await response.json())[path === 'workouts' ? 'workout' : 'calculation']._id);
  }
  assert.equal(logs.length, 2);
  assert.ok(!logs.join(' ').includes('private-feed-details'));
});

test('primary failures do not create feed records, and database outages return 503 safely', async t => {
  t.mock.method(console, 'error', () => {});
  for (const [code, expected] of [[undefined, 500], ['DB_UNAVAILABLE', 503]]) {
    const f = backendFixture();
    f.repositories.WorkoutSession.create = async () => { throw Object.assign(new Error('private-driver-details'), { code }); };
    const { POST } = await f.loader.load('src/app/api/workouts/route.js');
    const response = await POST(request(workout));
    assert.equal(response.status, expected);
    assert.ok(!(await response.text()).includes('private-driver-details'));
    assert.equal(f.repositories.UserActivity.records.length, 0);
  }
});

test('concurrent favorite additions across handler instances create one favorite and one event', async () => {
  const f = backendFixture();
  const a = await f.loader.load('src/app/api/favorites/route.js');
  const b = await createLoader(f.overrides).load('src/app/api/favorites/route.js');
  const responses = await Promise.all(Array.from({ length: 20 }, (_, index) =>
    (index % 2 ? a : b).POST(request({ ...favorite, userId: otherId }))));
  assert.ok(responses.every(response => response.status === 200));
  const payloads = await Promise.all(responses.map(response => response.json()));
  assert.equal(payloads.filter(body => body.favorite).length, 1);
  assert.equal(f.repositories.User.records[0].favoriteExercises.length, 1);
  assert.equal(f.repositories.User.records[0].authVersion, 5);
  assert.equal(f.repositories.UserActivity.records.length, 1);
  for (const call of f.repositories.User.calls) {
    assert.equal(call.query._id, userId);
    assert.equal(call.options.runValidators, true);
    assert.equal(call.options.upsert, undefined);
  }
});

test('concurrent favorite additions and removals preserve unrelated favorites and auth state', async () => {
  const f = backendFixture();
  f.repositories.User.records[0].favoriteExercises.push({ ...favorite, exerciseId: 'remove' });
  const collection = await f.loader.load('src/app/api/favorites/route.js');
  const individual = await f.loader.load('src/app/api/favorites/[id]/route.js');
  const responses = await Promise.all([
    collection.POST(request({ ...favorite, exerciseId: 'keep-a' })),
    collection.POST(request({ ...favorite, exerciseId: 'keep-b' })),
    individual.DELETE(request({ userId: otherId }), { params: Promise.resolve({ id: 'remove' }) }),
  ]);
  assert.ok(responses.every(response => response.status === 200));
  assert.deepEqual(f.repositories.User.records[0].favoriteExercises.map(item => item.exerciseId).sort(), ['keep-a', 'keep-b']);
  assert.equal(f.repositories.User.records[0].authVersion, 5);
  assert.equal(f.repositories.UserActivity.records.length, 3);
});

test('only one concurrent favorite removal succeeds; missing users remain 404', async () => {
  const f = backendFixture();
  f.repositories.User.records[0].favoriteExercises.push(favorite);
  const { DELETE } = await f.loader.load('src/app/api/favorites/[id]/route.js');
  const invoke = () => DELETE(request({}), { params: Promise.resolve({ id: favorite.exerciseId }) });
  const responses = await Promise.all([invoke(), invoke()]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 404]);
  assert.equal(f.repositories.UserActivity.records.length, 1);
  f.repositories.User.records.length = 0;
  assert.equal((await invoke()).status, 404);
});

test('contact templates escape HTML and contain no user-controlled server logs', async t => {
  const logs = [];
  t.mock.method(console, 'log', (...args) => logs.push(args));
  const f = backendFixture();
  const { POST } = await f.loader.load('src/app/api/contact/route.js');
  const response = await POST(request({ name: '<b>Visitor</b>', email: 'visitor@example.com', feedback: '<script>alert("x")</script>' }));
  assert.equal(response.status, 200);
  assert.equal(f.messages.length, 1);
  assert.ok(f.messages[0].html.includes('&lt;script&gt;'));
  assert.ok(!f.messages[0].html.includes('<script>'));
  assert.ok(f.messages[0].text.includes('<script>'));
  assert.equal(logs.length, 0);
});
