import { createHmac } from 'node:crypto';
import dbConnect from '../db/connect.js';
import AuthRateLimit from '../db/models/AuthRateLimit.js';
import { getJwtSecret } from './config.js';

// The built-in unique _id makes the counter atomic across serverless instances.
// Expiry is part of the key; correctness never depends on MongoDB's TTL sweep.
export async function consumeLimit(scope, key, limit, windowMs, now = Date.now()) {
  const bucket = Math.floor(now / windowMs);
  const id = createHmac('sha256', getJwtSecret()).update(JSON.stringify([scope, key, bucket])).digest('hex');
  await dbConnect();
  try {
    await AuthRateLimit.findOneAndUpdate(
      { _id: id, count: { $lt: limit } },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowMs) } },
      { upsert: true, new: true, setDefaultsOnInsert: false },
    );
    return true;
  } catch (error) {
    // A full bucket (or a concurrent upsert) hits the unique _id constraint.
    if (error.code === 11000) return false;
    throw error; // Fail closed when persistence is unavailable.
  }
}

export async function limitAuthRequest(request, scope, key, limit, windowMs = 15 * 60 * 1000) {
  if (!await consumeLimit(`${scope}:global`, 'all', 500, windowMs)) return false;
  // Only trust a client IP header explicitly configured for an ingress that overwrites it.
  const header = process.env.AUTH_TRUSTED_IP_HEADER;
  const ip = header ? request.headers?.get(header)?.trim() : null;
  if (ip && !await consumeLimit(`${scope}:ip`, ip, 50, windowMs)) return false;
  return consumeLimit(`${scope}:account`, key, limit, windowMs);
}
