import { readJson } from '@/lib/api/validation';
import bcrypt from 'bcryptjs';
import dbConnect from '@/lib/db/connect';
import User from '@/lib/db/models/User';
import { authJson, authError, normalizeEmail, validPassword } from '@/lib/auth/http';
import { limitAuthRequest } from '@/lib/auth/rateLimit';

// The UI only checks success before sending the user to login.
const accepted = () => authJson({ message: 'If these details can be used, your account is ready. You can sign in or reset your password.' }, 201);

export async function POST(request) {
  try {
    const body = await readJson(request);
    const email = normalizeEmail(body?.email);
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!email || username.length < 3 || username.length > 100 || !name || name.length > 100 || !validPassword(body?.password)) {
      return authJson({ error: 'Provide valid account details and a password of 6 or more characters (at most 72 bytes).' }, 400);
    }
    if (!await limitAuthRequest(request, 'register', email, 5)) {
      return authJson({ error: 'Too many attempts. Please try again later.' }, 429);
    }
    const password = await bcrypt.hash(body.password, 10);
    await dbConnect();
    // Do not disclose whether an email or username already exists.
    const existing = await User.findOne({ $or: [{ email }, { username }] });
    if (!existing) await User.create({ username, email, password, name });
    return accepted();
  } catch (error) {
    if (error.code === 11000) return accepted();
    if (error.name === 'ValidationError') return authJson({ error: 'Invalid account details' }, 400);
    return authError(error, 'Account creation is temporarily unavailable. Please try again later.');
  }
}
