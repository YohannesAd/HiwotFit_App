import { readJson } from '@/lib/api/validation';
import { authJson, authError, validPassword } from '@/lib/auth/http';
import { removeAuthCookie } from '@/lib/auth/jwt';
import { limitAuthRequest } from '@/lib/auth/rateLimit';
import { completePasswordReset, resetTokenHash } from '@/lib/auth/passwordReset';

export async function POST(request) {
  try {
    const body = await readJson(request);
    if (typeof body?.resetToken !== 'string' || !/^[a-f0-9]{64}$/.test(body.resetToken)) {
      return authJson({ error: 'Invalid or expired reset token' }, 400);
    }
    if (!validPassword(body.newPassword, 8)) {
      return authJson({ error: 'Password must have at least 8 characters and at most 72 bytes' }, 400);
    }
    if (!await limitAuthRequest(request, 'reset-complete', resetTokenHash(body.resetToken), 10)) {
      return authJson({ error: 'Too many attempts. Please try again later.' }, 429);
    }
    if (!await completePasswordReset(body.resetToken, body.newPassword)) {
      return authJson({ error: 'Invalid or expired reset token' }, 400);
    }
    const response = authJson({ message: 'Password has been reset successfully' });
    removeAuthCookie(response);
    return response;
  } catch (error) {
    return authError(error, 'An error occurred while resetting your password');
  }
}
