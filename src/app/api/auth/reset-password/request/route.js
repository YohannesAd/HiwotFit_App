import { readJson } from '@/lib/api/validation';
import { after } from 'next/server';
import { authJson, authError, normalizeEmail } from '@/lib/auth/http';
import { limitAuthRequest, consumeLimit } from '@/lib/auth/rateLimit';
import { getJwtSecret } from '@/lib/auth/config';
import { requestPasswordReset } from '@/lib/auth/passwordReset';

export const maxDuration = 30;
const accepted = () => authJson({ message: 'If your email is registered, you will receive a password reset code' });

export async function POST(request) {
  try {
    const email = normalizeEmail((await readJson(request))?.email);
    if (!email) return authJson({ error: 'A valid email is required' }, 400);
    getJwtSecret();
    // Apply the same persistent limits to existing and unknown email addresses.
    if (!await limitAuthRequest(request, 'reset-request', email, 3) ||
        !await consumeLimit('reset-cooldown', email, 1, 60 * 1000)) return accepted();
    // Account lookup and SMTP happen after the response, removing their timing signal.
    // Next.js keeps this callback alive for the serverless request lifetime.
    after(async () => {
      try { await requestPasswordReset(email); }
      catch { console.error('Password reset request could not be completed.'); }
    });
    return accepted();
  } catch (error) {
    return authError(error, 'An error occurred while processing your request');
  }
}
