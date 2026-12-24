import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import User from '../src/lib/db/models/User.js';
import Note from '../src/lib/db/models/Note.js';
import WorkoutSession from '../src/lib/db/models/WorkoutSession.js';
import CalorieCalculation from '../src/lib/db/models/CalorieCalculation.js';
import UserActivity from '../src/lib/db/models/UserActivity.js';
import AuthRateLimit from '../src/lib/db/models/AuthRateLimit.js';
import RevokedSession from '../src/lib/db/models/RevokedSession.js';
import { createLoader, memoryRepository, userId, otherId, secret } from './helpers/security.js';
import { workout } from './helpers/backend.js';

const event = {
  activityType: 'workout_completed', title: 'Completed workout', relatedId: otherId, relatedType: 'WorkoutSession',
  metadata: { workoutName: 'Workout', primaryMuscleGroup: 'chest', duration: 30, caloriesBurned: 100, exerciseCount: 1 },
};

test('declared core indexes match supplied counts, including each implicit unique primary index', () => {
  for (const [model, count, collection] of [[User, 3, 'users'], [WorkoutSession, 3, 'workoutsessions'], [CalorieCalculation, 1, 'caloriecalculations'], [Note, 4, 'notes'], [UserActivity, 3, 'useractivities']]) {
    assert.equal(model.schema.indexes().length + 1, count);
    assert.equal(model.collection.name, collection);
  }
  for (const model of [Note, WorkoutSession, CalorieCalculation, UserActivity]) {
    assert.equal(model.schema.path('userId').instance, 'ObjectId');
    assert.equal(model.schema.path('userId').options.ref, 'User');
    assert.equal(model.schema.path('userId').options.required, true);
  }
  assert.equal(UserActivity.schema.path('relatedId').options.refPath, 'relatedType');
});

test('authentication state declares valid hashed keys and absolute-date TTL cleanup', async () => {
  for (const model of [AuthRateLimit, RevokedSession]) {
    assert.equal(model.schema.path('_id').instance, 'String');
    assert.equal(model.schema.path('_id').options.required, true);
    assert.ok(model.schema.indexes().some(([keys, options]) => keys.expiresAt === 1 && options.expireAfterSeconds === 0));
    const valid = { _id: 'a'.repeat(64), count: 1, expiresAt: new Date(Date.now() + 1000) };
    await new model(valid).validate();
    await assert.rejects(new model({ ...valid, _id: 'raw-token' }).validate(), { name: 'ValidationError' });
    await assert.rejects(new model({ ...valid, expiresAt: undefined }).validate(), { name: 'ValidationError' });
  }
  for (const count of [0, -1, 0.5, Infinity]) await assert.rejects(new AuthRateLimit({ _id: 'a'.repeat(64), count, expiresAt: new Date() }).validate(), { name: 'ValidationError' });
});

test('activity metadata is specific to the event and no unrelated fieldsUpdated default is created', async () => {
  const doc = new UserActivity({ ...event, userId });
  await doc.validate();
  assert.equal(doc.toObject().metadata.fieldsUpdated, undefined);
  const favorite = new UserActivity({ userId, activityType: 'favorite_added', title: 'Favorite', metadata: { exerciseTitle: 'Push up', exerciseCategory: 'chest' } });
  await favorite.validate();
  assert.equal(favorite.toObject().metadata.fieldsUpdated, undefined);
  const legacy = UserActivity.hydrate({ _id: otherId, userId, ...event, metadata: { ...event.metadata, fieldsUpdated: [] } });
  assert.deepEqual(legacy.toObject().metadata.fieldsUpdated, []);
});

test('invalid activity relationships, incomplete metadata and profile-field lists are rejected on writes', async () => {
  for (const patch of [
    { relatedType: null }, { relatedId: null }, { relatedType: 'User' }, { metadata: null },
    { metadata: { ...event.metadata, exerciseCount: -1 } },
    { metadata: { ...event.metadata, exerciseTitle: 'Wrong event field' } },
  ]) await assert.rejects(new UserActivity({ ...event, userId, ...patch }).validate(), { name: 'ValidationError' });
  const profile = { userId, activityType: 'profile_updated', title: 'Profile', relatedType: 'User', relatedId: userId };
  await new UserActivity({ ...profile, metadata: { fieldsUpdated: ['name'] } }).validate();
  for (const patch of [{ relatedId: otherId }, { metadata: { fieldsUpdated: [] } }, { metadata: { fieldsUpdated: ['password'] } }]) {
    await assert.rejects(new UserActivity({ ...profile, metadata: { fieldsUpdated: ['name'] }, ...patch }).validate(), { name: 'ValidationError' });
  }
});

test('duplicate creation-event retries deduplicate through the existing unique primary key', async t => {
  const repository = memoryRepository();
  const logs = [];
  t.mock.method(console, 'error', (...args) => logs.push(args));
  const overrides = { '@/lib/db/models/UserActivity': { default: repository } };
  const a = await createLoader(overrides).load('src/lib/services/activities.js');
  const b = await createLoader(overrides).load('src/lib/services/activities.js');
  const outcomes = await Promise.all(Array.from({ length: 20 }, (_, index) => (index % 2 ? a : b).recordActivity(userId, { ...event, userId: otherId })));
  assert.ok(outcomes.every(Boolean));
  assert.equal(repository.records.length, 1);
  assert.equal(repository.records[0].userId, userId);
  assert.equal(logs.filter(args => args[0] === 'Activity feed write failed').length, 0);
  const favorite = { activityType: 'favorite_added', title: 'Favorite', metadata: { exerciseTitle: 'Push up', exerciseCategory: 'chest' } };
  await a.recordActivity(userId, favorite);
  await a.recordActivity(userId, favorite);
  assert.equal(repository.records.length, 3); // A remove/re-add sequence remains meaningful history.
});

test('workout duration matches timestamps without inventing legacy exercises', async () => {
  await assert.rejects(new WorkoutSession({ ...workout, userId, duration: 999 }).validate(), { name: 'ValidationError' });
  const doc = WorkoutSession.hydrate({ _id: otherId, ...workout, userId, duration: 30, exercises: [] });
  assert.deepEqual(doc.toObject().exercises, []);
});

test('regular session checks exclude profile bytes; the session endpoint can explicitly retrieve them', async t => {
  const prior = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  try {
    const queries = [];
    t.mock.method(User.collection, 'findOne', async (query, options) => {
      queries.push(options.projection);
      return { _id: userId, name: 'Member', username: 'member', email: 'member@example.com', profilePicture: 'legacy-picture' };
    });
    const token = jwt.sign({ id: userId }, secret, { algorithm: 'HS256', expiresIn: '15m' });
    const loader = createLoader({
      '@/lib/db/models/User': { default: User },
      '@/lib/db/models/RevokedSession': { default: { exists: async () => false } },
      'next/headers': { cookies: async () => ({ get: () => ({ value: token }) }) },
    });
    const auth = await loader.load('src/lib/auth/jwt.js');
    assert.equal((await auth.getCurrentUser()).profilePicture, undefined);
    assert.deepEqual(Object.keys(queries[0]).sort(), ['authVersion', 'email', 'name', 'username']);
    assert.equal((await auth.getCurrentUser({ includeProfilePicture: true })).profilePicture, 'legacy-picture');
    assert.equal(queries[1].profilePicture, 1);
  } finally {
    if (prior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prior;
  }
});

test('note listing requests attachment metadata while the owned detail keeps file bodies', async t => {
  const metadata = { _id: otherId, fileName: 'old.txt', fileType: 'text/plain', fileSize: 4 };
  let projection;
  t.mock.method(Note.collection, 'find', (query, options) => {
    projection = options.projection;
    return { toArray: async () => [{ _id: userId, userId, title: 'Note', content: 'Text', attachments: [metadata] }] };
  });
  t.mock.method(Note.collection, 'findOne', async () => ({ _id: userId, userId, title: 'Note', content: 'Text', attachments: [{ ...metadata, fileData: 'legacy-data' }] }));
  const loader = createLoader({ '@/lib/db/models/Note': { default: Note }, '@/lib/auth/jwt': { getCurrentUser: async () => ({ id: userId }) } });
  const collection = await loader.load('src/app/api/notes/route.js');
  assert.equal((await collection.GET()).status, 200);
  assert.equal(projection['attachments.fileData'], undefined);
  assert.equal(projection.attachments, undefined);
  assert.equal(projection['attachments.fileName'], 1);
  const detail = await loader.load('src/app/api/notes/[id]/route.js');
  const response = await detail.GET(null, { params: Promise.resolve({ id: userId }) });
  assert.equal((await response.json()).attachments[0].fileData, 'legacy-data');
});
