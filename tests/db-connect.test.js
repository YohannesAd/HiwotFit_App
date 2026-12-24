import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import dbConnect from '../src/lib/db/connect.js';

const originalUri = process.env.MONGODB_URI;

beforeEach(() => {
  global.mongoose.conn = null;
  global.mongoose.promise = null;
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/connection-test';
});

afterEach(() => {
  mock.restoreAll();
  if (originalUri === undefined) delete process.env.MONGODB_URI;
  else process.env.MONGODB_URI = originalUri;
});

test('a failed connection is cleared so the next request can recover', async () => {
  const failure = new Error('querySrv ENOTFOUND _mongodb._tcp.example.invalid');
  const connection = {};
  let attempts = 0;
  mock.method(mongoose, 'connect', async () => {
    if (++attempts === 1) throw failure;
    return connection;
  });
  await assert.rejects(dbConnect(), error => {
    assert.match(error.message, /DNS lookup failed/);
    assert.equal(error.cause, failure);
    return true;
  });
  assert.equal(global.mongoose.promise, null);
  assert.equal(await dbConnect(), connection);
  assert.equal(attempts, 2);
});

test('concurrent requests share a connection and reuse it after success', async () => {
  const connection = {};
  const connect = mock.method(mongoose, 'connect', async () => connection);
  assert.deepEqual(await Promise.all([dbConnect(), dbConnect()]), [connection, connection]);
  assert.equal(await dbConnect(), connection);
  assert.equal(connect.mock.callCount(), 1);
});

test('missing configuration fails at request time and can be corrected', async () => {
  delete process.env.MONGODB_URI;
  const connect = mock.method(mongoose, 'connect', async () => ({}));
  await assert.rejects(dbConnect(), /MONGODB_URI/);
  assert.equal(connect.mock.callCount(), 0);
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/connection-test';
  await dbConnect();
  assert.equal(connect.mock.callCount(), 1);
});


test('temporarily disconnected cached clients retain their pool across warm invocations', async () => {
  const connection = { connection: { readyState: 0 } };
  global.mongoose.conn = connection;
  const connect = mock.method(mongoose, 'connect', async () => ({}));
  const results = await Promise.all(Array.from({ length: 20 }, () => dbConnect()));
  assert.ok(results.every(result => result === connection));
  assert.equal(connect.mock.callCount(), 0);
});

test('Mongoose reconnecting clients are retained rather than opening another pool', async () => {
  const connection = { connection: { readyState: 2 } };
  global.mongoose.conn = connection;
  const connect = mock.method(mongoose, 'connect', async () => ({}));
  assert.equal(await dbConnect(), connection);
  assert.equal(connect.mock.callCount(), 0);
});

test('failed concurrent connects share one rejection, return a safe error code, and can recover', async () => {
  const failure = new Error('private-driver-details');
  const connect = mock.method(mongoose, 'connect', async () => { throw failure; });
  const outcomes = await Promise.allSettled(Array.from({ length: 10 }, () => dbConnect()));
  assert.equal(connect.mock.callCount(), 1);
  for (const result of outcomes) {
    assert.equal(result.status, 'rejected');
    assert.equal(result.reason.code, 'DB_UNAVAILABLE');
    assert.equal(result.reason.cause, failure);
    assert.ok(!result.reason.message.includes('private-driver-details'));
  }
  mock.restoreAll();
  const connection = {};
  const retry = mock.method(mongoose, 'connect', async () => connection);
  assert.equal(await dbConnect(), connection);
  assert.equal(retry.mock.callCount(), 1);
});

test('module reloads reuse the same global warm connection', async () => {
  const connection = {};
  const connect = mock.method(mongoose, 'connect', async () => connection);
  await dbConnect();
  const reloaded = await import('../src/lib/db/connect.js?backend-cache-regression');
  assert.equal(await reloaded.default(), connection);
  assert.equal(connect.mock.callCount(), 1);
});


test('connection establishment never automatically provisions collections or indexes', async () => {
  const connect = mock.method(mongoose, 'connect', async () => ({}));
  await dbConnect();
  const options = connect.mock.calls[0].arguments[1];
  assert.equal(options.autoIndex, false);
  assert.equal(options.autoCreate, false);
  assert.equal(options.serverSelectionTimeoutMS, 10000);
});
