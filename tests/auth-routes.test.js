import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { createLoader, memoryRepository, request, userId, otherId, secret } from './helpers/security.js';

process.env.JWT_SECRET = secret;
const password = 'existing-password';
const hash = bcrypt.hashSync(password, 10);
const account = { _id: userId, email: 'member@example.com', username: 'member', name: 'Member', password: hash, profilePicture: '' };
function fixture({ records = [account], allowed = true, ...overrides } = {}) {
  const users = memoryRepository(records);
  const calls = [];
  const loader = createLoader({
    '@/lib/db/models/User': { default: users },
    '@/lib/db/models/RevokedSession': { default: memoryRepository() },
    '@/lib/auth/rateLimit': { limitAuthRequest: async (...args) => { calls.push(args); return allowed; } },
    ...overrides,
  });
  return { users, calls, loader };
}

test('login preserves existing passwords, normalizes email and sets a private cookie', async () => {
  const { loader, users, calls } = fixture();
  const { POST } = await loader.load('src/app/api/auth/login/route.js');
  const response = await POST(request({ email: ' MEMBER@example.com ', password }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const data = await response.json();
  assert.equal(data.user.id, userId);
  assert.equal(data.user.password, undefined);
  assert.equal(data.token, undefined);
  assert.equal(response.cookies.get('auth_token').httpOnly, true);
  assert.equal(users.calls.find(call => call.method === 'updateOne').changes.$set.password, undefined);
  assert.equal(calls[0][2], 'member@example.com');
});

test('unknown accounts and wrong passwords have identical responses and both compare bcrypt', async () => {
  let comparisons = 0;
  const { loader } = fixture({ bcryptjs: { default: {
    ...bcrypt, compare: async (...args) => { comparisons++; return bcrypt.compare(...args); },
  } } });
  const { POST } = await loader.load('src/app/api/auth/login/route.js');
  const wrong = await POST(request({ email: account.email, password: 'incorrect' }));
  const unknown = await POST(request({ email: 'unknown@example.com', password: 'incorrect' }));
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(await wrong.json(), await unknown.json());
  assert.equal(comparisons, 2);
});

test('authentication rejects query operators, invalid JSON and throttled attempts before login', async () => {
  const { loader, users } = fixture({ allowed: false });
  const { POST } = await loader.load('src/app/api/auth/login/route.js');
  for (const body of [null, { email: { $ne: null }, password }, { email: account.email, password: { $ne: null } }]) {
    assert.equal((await POST(request(body))).status, 400);
  }
  assert.equal((await POST({ json: async () => { throw new SyntaxError('invalid'); } })).status, 400);
  assert.equal((await POST(request({ email: account.email, password }))).status, 429);
  assert.equal(users.calls.length, 0);
});

test('registration hashes new passwords and conceals existing email and username matches', async () => {
  const { loader, users } = fixture();
  const { POST } = await loader.load('src/app/api/auth/register/route.js');
  const body = { email: 'new@example.com', username: 'new-member', name: 'New member', password: 'new-password' };
  const created = await POST(request(body));
  const existingEmail = await POST(request({ ...body, username: 'another-member' }));
  const existingUsername = await POST(request({ ...body, email: 'another@example.com' }));
  assert.equal(created.status, 201);
  assert.equal(existingEmail.status, created.status);
  assert.equal(existingUsername.status, created.status);
  const expected = await created.json();
  assert.deepEqual(await existingEmail.json(), expected);
  assert.deepEqual(await existingUsername.json(), expected);
  assert.equal(expected.user, undefined);
  const newAccount = users.records.find(user => user.email === body.email);
  assert.ok(await bcrypt.compare(body.password, newAccount.password));
  assert.notEqual(newAccount.password, body.password);
  assert.equal(users.records.length, 2);
});

test('registration conceals duplicate insert races and raw database errors', async t => {
  const messages = [];
  t.mock.method(console, 'error', (...args) => messages.push(args.join(' ')));
  const users = memoryRepository();
  users.create = async () => { throw Object.assign(new Error('private-database-details'), { code: 11000 }); };
  const { loader } = fixture({ '@/lib/db/models/User': { default: users } });
  const { POST } = await loader.load('src/app/api/auth/register/route.js');
  const body = { email: 'new@example.com', username: 'new-member', name: 'New member', password: 'new-password' };
  assert.equal((await POST(request(body))).status, 201);
  users.create = async () => { throw new Error('private-database-details'); };
  const failed = await POST(request(body));
  assert.equal(failed.status, 500);
  assert.ok(!(await failed.text()).includes('private-database-details'));
  assert.ok(!messages.join(' ').includes('private-database-details'));
});

test('profile update uses the session owner and never accepts password or ownership fields', async () => {
  const { loader, users } = fixture({
    '@/lib/auth/jwt': { getCurrentUser: async () => ({ id: userId }) },
  });
  const { PUT } = await loader.load('src/app/api/auth/profile/route.js');
  const response = await PUT(request({ name: 'Updated', _id: otherId, password: 'plaintext', authVersion: 999, resetPasswordCodeHash: 'injected' }));
  assert.equal(response.status, 200);
  assert.equal(users.records[0]._id, userId);
  assert.equal(users.records[0].password, hash);
  assert.equal(users.records[0].authVersion, undefined);
  assert.deepEqual(users.calls.at(-1).query, { _id: userId });
  assert.deepEqual(users.calls.at(-1).changes, { $set: { name: 'Updated' } });
  assert.equal((await PUT(request({ name: { $ne: null } }))).status, 400);
});

test('logout clears its cookie and reports revocation failure without exposing infrastructure details', async t => {
  t.mock.method(console, 'error', () => {});
  let cleared = false;
  const { POST } = await createLoader({ '@/lib/auth/jwt': {
    getAuthCookie: async () => 'credential',
    revokeSession: async () => { throw new Error('private-storage-details'); },
    removeAuthCookie: () => { cleared = true; },
  } }).load('src/app/api/auth/logout/route.js');
  const response = await POST();
  assert.equal(response.status, 500);
  assert.equal(cleared, true);
  assert.ok(!(await response.text()).includes('private-storage-details'));
});
