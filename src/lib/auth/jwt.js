import jwt from 'jsonwebtoken';
import { createHash, randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import dbConnect from '../db/connect.js';
import User from '../db/models/User.js';
import RevokedSession from '../db/models/RevokedSession.js';
import { getJwtSecret } from './config.js';

const SESSION_SECONDS = 30 * 24 * 60 * 60;

export function generateToken(user) {
  return jwt.sign({
    id: (user._id || user.id).toString(),
    purpose: 'session', version: user.authVersion || 0,
  }, getJwtSecret(), { algorithm: 'HS256', expiresIn: SESSION_SECONDS, jwtid: randomUUID() });
}

export function verifyToken(token) {
  const secret = getJwtSecret();
  if (typeof token !== 'string' || token.length > 4096) return null;
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'], maxAge: SESSION_SECONDS });
    if (typeof payload.id !== 'string' || !/^[a-f\d]{24}$/i.test(payload.id) || !Number.isInteger(payload.exp) ||
        !Number.isInteger(payload.iat) || payload.iat > Math.floor(Date.now() / 1000) + 30 ||
        (payload.purpose !== undefined && payload.purpose !== 'session') ||
        (payload.version !== undefined && (!Number.isInteger(payload.version) || payload.version < 0))) return null;
    // Existing custom JWT sessions have no purpose/version and remain valid as version 0.
    return payload;
  } catch {
    return null;
  }
}

function cookieOptions() {
  return {
    name: 'auth_token', httpOnly: true, path: '/', sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production', maxAge: SESSION_SECONDS,
  };
}

export function setAuthCookie(response, token) {
  response.cookies.set({ ...cookieOptions(), value: token });
}

export function removeAuthCookie(response) {
  response.cookies.set({ ...cookieOptions(), value: '', maxAge: 0, expires: new Date(0) });
}

export async function getAuthCookie() {
  return (await cookies()).get('auth_token')?.value || null;
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

export async function revokeSession(token) {
  const payload = token ? verifyToken(token) : null;
  if (!payload) return;
  await dbConnect();
  await RevokedSession.updateOne({ _id: tokenHash(token) }, {
    $set: { expiresAt: new Date(payload.exp * 1000) },
  }, { upsert: true });
}

export async function getCurrentUser({ includeProfilePicture = false } = {}) {
  const token = await getAuthCookie();
  const payload = token ? verifyToken(token) : null;
  if (!payload) return null;
  await dbConnect();
  const revoked = await RevokedSession.exists({ _id: tokenHash(token), expiresAt: { $gt: new Date() } });
  if (revoked) return null;
  const fields = 'email name username authVersion' + (includeProfilePicture ? ' profilePicture' : '');
  const user = await User.findById(payload.id).select(fields).lean();
  if (!user || (user.authVersion || 0) !== (payload.version || 0)) return null;
  const currentUser = { id: user._id.toString(), email: user.email, name: user.name, username: user.username };
  if (includeProfilePicture) currentUser.profilePicture = user.profilePicture || '';
  return currentUser;
}
