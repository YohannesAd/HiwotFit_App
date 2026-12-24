import { readJson } from '@/lib/api/validation';
import { authJson, authError, normalizeEmail } from '@/lib/auth/http';
import { limitAuthRequest } from '@/lib/auth/rateLimit';
import { verifyResetCode } from '@/lib/auth/passwordReset';

export async function POST(request) {
  try {
    const body = await readJson(request);
    const email = normalizeEmail(body?.email);
    if (!email || typeof body?.code !== 'string' || !/^\d{6}$/.test(body.code)) {
      return authJson({ error: 'Invalid or expired verification code' }, 400);
    }
    if (!await limitAuthRequest(request, 'reset-verify', email, 10)) {
      return authJson({ error: 'Invalid or expired verification code' }, 400);
    }
    const resetToken = await verifyResetCode(email, body.code);
    if (!resetToken) return authJson({ error: 'Invalid or expired verification code' }, 400);
    return authJson({ message: 'Verification successful', resetToken });
  } catch (error) {
    return authError(error, 'An error occurred while verifying the code');
  }
}
