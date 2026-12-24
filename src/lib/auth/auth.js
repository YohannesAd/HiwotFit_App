import { getCurrentUser } from './jwt';

// Kept for favorites callers; session verification lives in getCurrentUser.
export async function verifyAuth() {
  const user = await getCurrentUser();
  return user ? { isAuthenticated: true, userId: user.id, user } : { isAuthenticated: false };
}
