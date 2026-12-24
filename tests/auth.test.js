import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { NextRequest, NextResponse } from 'next/server.js';
import User from '../src/lib/db/models/User.js';
import { createLoader, memoryRepository, userId, secret } from './helpers/security.js';

process.env.JWT_SECRET = secret;
function authFixture() {
  const users = memoryRepository([{ _id: userId, email: 'member@example.com', username: 'member', name: 'Member' }]);
  const revoked = memoryRepository();
  let token;
  const loader = createLoader({
    '@/lib/db/models/User': { default: users },
    '@/lib/db/models/RevokedSession': { default: revoked },
    'next/headers': { cookies: async () => ({ get: () => token ? { value: token } : undefined }) },
  });
  return { loader, users, revoked, setToken: value => { token = value; } };
}

test('JWT config fails closed without a secure secret', async () => {
  const { getJwtSecret } = await createLoader().load('src/lib/auth/config.js');
  try {
    for (const value of [undefined, '', 'short', 'your-secret-key-change-in-production', '<replace-with-a-cryptographically-random-secret>']) {
      if (value === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = value;
      assert.throws(getJwtSecret, /JWT_SECRET/);
    }
  } finally { process.env.JWT_SECRET = secret; }
  assert.equal(getJwtSecret(), secret);
});

test('session JWTs expire in 30 days and reject invalid credentials and claims', async () => {
  const { loader } = authFixture();
  const auth = await loader.load('src/lib/auth/jwt.js');
  const token = auth.generateToken({ _id: userId, email: 'private@example.com' });
  const payload = auth.verifyToken(token);
  assert.equal(payload.id, userId);
  assert.equal(payload.exp - payload.iat, 30 * 24 * 60 * 60);
  assert.equal(payload.purpose, 'session');
  assert.equal(payload.email, undefined);
  assert.notEqual(auth.generateToken({ _id: userId }), token);
  const sign = (claims, options = { expiresIn: '15m' }) => jwt.sign(claims, secret, options);
  for (const invalid of [
    'invalid', token + 'x',
    sign({ id: userId }, { expiresIn: -1 }),
    sign({ id: userId }, { algorithm: 'HS384', expiresIn: '15m' }),
    sign({ id: userId }, {}), sign({ id: userId }, { noTimestamp: true, expiresIn: '15m' }),
    sign({ userId }), sign({ id: [userId] }), sign({ id: 'invalid' }),
    sign({ id: userId, purpose: 'password-reset' }), sign({ id: userId, version: -1 }),
    sign({ id: userId, iat: Math.floor(Date.now() / 1000) + 120 }),
  ]) assert.equal(auth.verifyToken(invalid), null);
  assert.equal(auth.verifyToken(sign({ id: userId, email: 'member@example.com' })).id, userId);
});

test('sessions require an existing account, current password version, and no logout revocation', async () => {
  const fixture = authFixture();
  const auth = await fixture.loader.load('src/lib/auth/jwt.js');
  assert.equal(await auth.getCurrentUser(), null);
  const legacy = jwt.sign({ id: userId, email: 'member@example.com' }, secret, { expiresIn: '30d' });
  fixture.setToken(legacy);
  assert.equal((await auth.getCurrentUser()).id, userId);
  const current = auth.generateToken({ _id: userId });
  fixture.setToken(current);
  const logout = await fixture.loader.load('src/app/api/auth/logout/route.js');
  const response = await logout.POST();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie'), /Max-Age=0/i);
  assert.equal(await auth.getCurrentUser(), null);
  assert.equal(fixture.revoked.records.length, 1);
  assert.ok(!JSON.stringify(fixture.revoked.records).includes(current));
  fixture.setToken(legacy);
  fixture.users.records[0].authVersion = 1;
  assert.equal(await auth.getCurrentUser(), null);
  fixture.setToken(auth.generateToken({ _id: userId, authVersion: 1 }));
  assert.equal((await auth.getCurrentUser()).id, userId);
  fixture.users.records.length = 0;
  assert.equal(await auth.getCurrentUser(), null);
});

test('auth cookies use matching security settings on issue and removal', async () => {
  const { loader } = authFixture();
  const auth = await loader.load('src/lib/auth/jwt.js');
  const previous = process.env.NODE_ENV;
  try {
    for (const env of ['production', 'development']) {
      process.env.NODE_ENV = env;
      const issued = NextResponse.json({});
      auth.setAuthCookie(issued, 'test-token');
      const cookie = issued.cookies.get('auth_token');
      assert.equal(cookie.httpOnly, true);
      assert.equal(cookie.sameSite, 'lax');
      assert.equal(cookie.path, '/');
      assert.equal(cookie.secure, env === 'production');
      assert.equal(cookie.maxAge, 30 * 24 * 60 * 60);
      const cleared = NextResponse.json({});
      auth.removeAuthCookie(cleared);
      assert.equal(cleared.cookies.get('auth_token').maxAge, 0);
      assert.equal(cleared.cookies.get('auth_token').secure, cookie.secure);
    }
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});

test('MongoDB rate limits survive separate instances, concurrency and unswept expired buckets', async () => {
  const repository = memoryRepository();
  const overrides = { '@/lib/db/models/AuthRateLimit': { default: repository } };
  const first = await createLoader(overrides).load('src/lib/auth/rateLimit.js');
  const second = await createLoader(overrides).load('src/lib/auth/rateLimit.js');
  const results = await Promise.all(Array.from({ length: 40 }, (_, i) =>
    (i % 2 ? first : second).consumeLimit('test', 'member@example.com', 3, 60000, 120000)));
  assert.equal(results.filter(Boolean).length, 3);
  assert.equal(repository.records[0].count, 3);
  assert.equal(await second.consumeLimit('test', 'member@example.com', 3, 60000, 180000), true);
  assert.equal(repository.records.length, 2);
  assert.ok(!JSON.stringify(repository.records).includes('member@example.com'));
  assert.equal(repository.calls[0].options.upsert, true);
});

test('rate limit storage failures fail closed and spoofed IP headers are ignored by default', async () => {
  const repository = memoryRepository();
  const { limitAuthRequest } = await createLoader({ '@/lib/db/models/AuthRateLimit': { default: repository } }).load('src/lib/auth/rateLimit.js');
  const previous = process.env.AUTH_TRUSTED_IP_HEADER;
  try {
    delete process.env.AUTH_TRUSTED_IP_HEADER;
    for (let i = 0; i < 5; i++) {
      const allowed = await limitAuthRequest({ headers: new Headers({ 'x-forwarded-for': String(i) }) }, 'test', 'account', 2);
      assert.equal(allowed, i < 2);
    }
  } finally {
    if (previous === undefined) delete process.env.AUTH_TRUSTED_IP_HEADER;
    else process.env.AUTH_TRUSTED_IP_HEADER = previous;
  }
  const failing = await createLoader({ '@/lib/db/models/AuthRateLimit': { default: {
    findOneAndUpdate: async () => { throw new Error('Unavailable'); },
  } } }).load('src/lib/auth/rateLimit.js');
  await assert.rejects(failing.consumeLimit('test', 'account', 1, 60000), /Unavailable/);
});

test('API middleware rejects cross-origin mutations and permits same-origin requests', async () => {
  const { middleware } = await createLoader().load('src/middleware.js');
  const call = (method, headers, url = 'https://app.example.com/api/notes') => middleware(new NextRequest(url, {
    method, headers: { host: new URL(url).host, ...headers },
  }));
  assert.equal(call('POST', { origin: 'https://evil.example' }).status, 403);
  assert.equal(call('PUT', { 'sec-fetch-site': 'cross-site' }).status, 403);
  assert.equal(call('DELETE', { origin: 'https://sibling.example.com', 'sec-fetch-site': 'same-site' }).status, 403);
  assert.equal(call('POST', { origin: 'https://app.example.com' }).status, 200);
  assert.equal(call('POST', { origin: 'http://127.0.0.1:3197' }, 'http://127.0.0.1:3197/api/notes').status, 200);
  assert.equal(call('POST', { origin: 'null' }).status, 403);
  assert.equal(call('POST', {}).status, 200);
  assert.equal(call('GET', {}).status, 200);
});

test('saving an existing account cannot restore security defaults over a concurrent reset', async t => {
  let write;
  t.mock.method(User.collection, 'updateOne', async (query, changes) => {
    write = changes;
    return { matchedCount: 1, modifiedCount: 1 };
  });
  const user = User.hydrate({ _id: userId, email: 'member@example.com', username: 'member', name: 'Member' }, { password: 0 });
  user.name = 'Updated';
  await user.save();
  assert.equal(write.$set.authVersion, undefined);
  assert.equal(write.$set.resetPasswordAttempts, undefined);
  assert.equal(write.$set.password, undefined);
  assert.equal(User.schema.path('password').options.select, false);
  for (const field of ['resetPasswordCode', 'resetPasswordCodeHash', 'resetPasswordExpires', 'resetPasswordAttempts', 'resetPasswordTokenHash', 'resetPasswordTokenExpires']) {
    assert.equal(User.schema.path(field).options.select, false);
  }
});
