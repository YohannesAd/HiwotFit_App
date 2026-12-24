import { getAuthCookie, removeAuthCookie, revokeSession } from '@/lib/auth/jwt';
import { authJson, authError } from '@/lib/auth/http';

export async function POST() {
  let response;
  try {
    await revokeSession(await getAuthCookie());
    response = authJson({ message: 'Logout successful' });
  } catch (error) {
    response = authError(error, 'Unable to revoke this session. Please retry logout.');
  }
  // Always clear the browser cookie, including when persistence is unavailable.
  removeAuthCookie(response);
  return response;
}
