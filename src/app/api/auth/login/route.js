import { readJson } from '@/lib/api/validation';
import bcrypt from 'bcryptjs';
import dbConnect from '@/lib/db/connect';
import User from '@/lib/db/models/User';
import { generateToken, setAuthCookie } from '@/lib/auth/jwt';
import { authJson, authError, normalizeEmail, publicUser } from '@/lib/auth/http';
import { limitAuthRequest } from '@/lib/auth/rateLimit';

// Spend the same bcrypt work on an unknown account as on an incorrect password.
const dummyHash = bcrypt.hashSync('unused-login-timing-value', 10);

export async function POST(request) {
  try {
    const body = await readJson(request);
    const email = normalizeEmail(body?.email);
    const password = body?.password;
    if (!email || typeof password !== 'string' || !password || password.length > 1024) {
      return authJson({ error: 'A valid email and password are required' }, 400);
    }
    if (!await limitAuthRequest(request, 'login', email, 10)) {
      return authJson({ error: 'Too many attempts. Please try again later.' }, 429);
    }
    await dbConnect();
    const user = await User.findOne({ email }).select('+password');
    const matches = await bcrypt.compare(password, user?.password || dummyHash);
    if (!user || !matches) return authJson({ error: 'Invalid email or password' }, 401);

    const token = generateToken(user);
    // Update only this field so concurrent password resets cannot be overwritten.
    await User.updateOne({ _id: user._id }, { $set: { lastLogin: new Date() } });
    const response = authJson({ message: 'Login successful', user: publicUser(user) });
    setAuthCookie(response, token);
    return response;
  } catch (error) {
    return authError(error, 'An error occurred during login');
  }
}
