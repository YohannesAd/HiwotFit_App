import { getCurrentUser } from '@/lib/auth/jwt';
import { authJson, authError } from '@/lib/auth/http';

export async function GET() {
  try {
    return authJson({ user: await getCurrentUser({ includeProfilePicture: true }) });
  } catch (error) {
    return authError(error, 'An error occurred while fetching user data');
  }
}
