import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { createLoader, memoryRepository, request, userId, secret } from './helpers/security.js';

process.env.JWT_SECRET = secret;
const email = 'member@example.com';
function fixture() {
  const users = memoryRepository([{ _id: userId, email, name: 'Member', username: 'member', password: 'original-hash' }]);
  const rates = memoryRepository();
  const revoked = memoryRepository();
  const messages = [];
  let session;
  let delivery = true;
  const dependencies = {
    '@/lib/db/models/User': { default: users },
    '@/lib/db/models/AuthRateLimit': { default: rates },
    '@/lib/db/models/RevokedSession': { default: revoked },
    '@/lib/email/sendEmail': { sendEmail: async message => { messages.push(message); return delivery; } },
    'next/headers': { cookies: async () => ({ get: () => session ? { value: session } : undefined }) },
  };
  const loader = createLoader(dependencies);
  return { loader, users, rates, revoked, messages, dependencies, setDelivery: value => { delivery = value; }, setSession: value => { session = value; } };
}
async function issue(f) {
  const route = await f.loader.load('src/app/api/auth/reset-password/request/route.js');
  const response = await route.POST(request({ email: ' MEMBER@example.com ' }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  await f.loader.flushAfter();
  return f.messages.at(-1).text.match(/\b\d{6}\b/)[0];
}
async function verify(f, code, address = email) {
  const route = await f.loader.load('src/app/api/auth/reset-password/verify/route.js');
  return route.POST(request({ email: address, code }));
}
async function reset(f, resetToken, newPassword = 'replacement-password') {
  const route = await f.loader.load('src/app/api/auth/reset-password/reset/route.js');
  return route.POST(request({ resetToken, newPassword }));
}

test('reset codes are securely generated, hashed at rest and exchanged for a single-use credential', async t => {
  const f = fixture();
  const auth = await f.loader.load('src/lib/auth/jwt.js');
  const oldSession = auth.generateToken(f.users.records[0]);
  f.setSession(oldSession);
  assert.equal((await auth.getCurrentUser()).id, userId);
  t.mock.method(Math, 'random', () => { throw new Error('Insecure randomness must not be used'); });
  const code = await issue(f);
  const account = f.users.records[0];
  assert.match(code, /^\d{6}$/);
  assert.notEqual(account.resetPasswordCodeHash, code);
  assert.equal(account.resetPasswordCode, undefined);
  assert.ok(account.resetPasswordExpires > new Date());
  const verified = await verify(f, code);
  assert.equal(verified.status, 200);
  const { resetToken } = await verified.json();
  assert.match(resetToken, /^[a-f0-9]{64}$/);
  assert.notEqual(account.resetPasswordTokenHash, resetToken);
  assert.equal(account.resetPasswordCodeHash, undefined);
  assert.equal((await verify(f, code)).status, 400);
  const completed = await reset(f, resetToken);
  assert.equal(completed.status, 200);
  assert.equal(completed.cookies.get('auth_token').maxAge, 0);
  assert.ok(await bcrypt.compare('replacement-password', account.password));
  assert.equal(account.authVersion, 1);
  assert.equal(account.resetPasswordTokenHash, undefined);
  assert.equal(account.resetPasswordTokenExpires, undefined);
  assert.equal(await auth.getCurrentUser(), null);
  assert.equal((await reset(f, resetToken)).status, 400);
});

test('reset requests respond identically before account lookup and SMTP, including throttled requests', async () => {
  const f = fixture();
  const route = await f.loader.load('src/app/api/auth/reset-password/request/route.js');
  const existing = await route.POST(request({ email }));
  const unknown = await route.POST(request({ email: 'unknown@example.com' }));
  assert.equal(f.users.calls.length, 0);
  assert.equal(f.messages.length, 0);
  assert.equal(f.loader.pending.length, 2);
  assert.equal(existing.status, unknown.status);
  const payload = await existing.json();
  assert.deepEqual(await unknown.json(), payload);
  await f.loader.flushAfter();
  assert.equal(f.messages.length, 1);
  const secondInstance = createLoader(f.dependencies);
  const secondRoute = await secondInstance.load('src/app/api/auth/reset-password/request/route.js');
  const throttled = await secondRoute.POST(request({ email }));
  assert.equal(throttled.status, 200);
  assert.deepEqual(await throttled.json(), payload);
  assert.equal(secondInstance.pending.length, 0);
});

test('failed email delivery does not disclose an account or reset code', async t => {
  const f = fixture();
  f.setDelivery(false);
  const logs = [];
  t.mock.method(console, 'error', (...args) => logs.push(args.join(' ')));
  const code = await issue(f);
  assert.ok(logs.length > 0);
  assert.ok(!logs.join(' ').includes(code));
  assert.ok(!logs.join(' ').includes(email));
});

test('five failed guesses lock the challenge, including across concurrent serverless instances', async () => {
  const f = fixture();
  const code = await issue(f);
  const wrong = code === '111111' ? '222222' : '111111';
  const a = await f.loader.load('src/app/api/auth/reset-password/verify/route.js');
  const b = await createLoader(f.dependencies).load('src/app/api/auth/reset-password/verify/route.js');
  const responses = await Promise.all(Array.from({ length: 10 }, (_, index) =>
    (index % 2 ? a : b).POST(request({ email, code: wrong }))));
  assert.ok(responses.every(response => response.status === 400));
  assert.equal(f.users.records[0].resetPasswordAttempts, 5);
  assert.equal((await verify(f, code)).status, 400);
  assert.equal(f.users.records[0].password, 'original-hash');
});

test('the final permitted attempt can succeed and a code can only be exchanged once concurrently', async () => {
  const f = fixture();
  const code = await issue(f);
  f.users.records[0].resetPasswordAttempts = 4;
  assert.equal((await verify(f, code)).status, 200);
  const concurrent = fixture();
  const concurrentCode = await issue(concurrent);
  const results = await Promise.all([verify(concurrent, concurrentCode), verify(concurrent, concurrentCode)]);
  assert.deepEqual(results.map(response => response.status).sort(), [200, 400]);
});

test('expired, missing-expiry, legacy plaintext, wrong and unknown codes all have the same error', async () => {
  const f = fixture();
  const code = await issue(f);
  const account = f.users.records[0];
  const expected = { error: 'Invalid or expired verification code' };
  account.resetPasswordExpires = new Date(Date.now() - 1);
  const expired = await verify(f, code);
  assert.equal(expired.status, 400);
  assert.deepEqual(await expired.json(), expected);
  delete account.resetPasswordExpires;
  assert.deepEqual(await (await verify(f, code)).json(), expected);
  account.resetPasswordCode = code;
  account.resetPasswordExpires = new Date(Date.now() + 60000);
  delete account.resetPasswordCodeHash;
  assert.deepEqual(await (await verify(f, code)).json(), expected);
  assert.deepEqual(await (await verify(f, code, 'unknown@example.com')).json(), expected);
});

test('expired or missing-expiry reset credentials cannot change a password', async () => {
  const f = fixture();
  const code = await issue(f);
  const { resetToken } = await (await verify(f, code)).json();
  const account = f.users.records[0];
  account.resetPasswordTokenExpires = new Date(Date.now() - 1);
  const expired = await reset(f, resetToken);
  assert.equal(expired.status, 400);
  delete account.resetPasswordTokenExpires;
  assert.equal((await reset(f, resetToken)).status, 400);
  assert.equal(account.password, 'original-hash');
  assert.equal(account.authVersion, undefined);
});

test('concurrent reset submissions change the password exactly once', async () => {
  const f = fixture();
  const code = await issue(f);
  const { resetToken } = await (await verify(f, code)).json();
  const outcomes = await Promise.all([reset(f, resetToken, 'first-password'), reset(f, resetToken, 'second-password')]);
  assert.deepEqual(outcomes.map(response => response.status).sort(), [200, 400]);
  assert.equal(f.users.records[0].authVersion, 1);
  const winning = outcomes[0].status === 200 ? 'first-password' : 'second-password';
  assert.ok(await bcrypt.compare(winning, f.users.records[0].password));
});

test('a replacement reset request invalidates prior codes and credentials without altering the password', async () => {
  const f = fixture();
  const oldCode = await issue(f);
  const { resetToken } = await (await verify(f, oldCode)).json();
  const utility = await f.loader.load('src/lib/auth/passwordReset.js');
  await utility.requestPasswordReset(email);
  assert.equal((await reset(f, resetToken)).status, 400);
  assert.equal(f.users.records[0].password, 'original-hash');
  assert.equal(f.users.records[0].authVersion, undefined);
});

test('reset routes reject malformed input and never accept a session JWT as a reset credential', async () => {
  const f = fixture();
  const auth = await f.loader.load('src/lib/auth/jwt.js');
  const session = auth.generateToken(f.users.records[0]);
  assert.equal((await reset(f, session)).status, 400);
  assert.equal((await reset(f, 'a'.repeat(64), 'short')).status, 400);
  assert.equal((await reset(f, 'a'.repeat(64), 'x'.repeat(73))).status, 400);
  assert.equal((await verify(f, { $ne: null })).status, 400);
  assert.equal((await verify(f, '123456', { $ne: null })).status, 400);
  const route = await f.loader.load('src/app/api/auth/reset-password/request/route.js');
  assert.equal((await route.POST(request({ email: { $ne: null } }))).status, 400);
  assert.equal(f.users.calls.length, 0);
});
