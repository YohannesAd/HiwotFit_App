import dbConnect from '@/lib/db/connect';
import User from '@/lib/db/models/User';
import { verifyAuth } from '@/lib/auth/auth';
import { apiJson, apiError, ApiError } from '@/lib/api/http';
import { readJson } from '@/lib/api/validation';
import { favoriteInput } from '@/lib/validation/resources';
import { addFavorite } from '@/lib/services/favorites';

export async function GET() {
  try {
    const auth = await verifyAuth();
    if (!auth.isAuthenticated) throw new ApiError(401, 'Authentication required');
    await dbConnect();
    const user = await User.findById(auth.userId).select('favoriteExercises');
    if (!user) throw new ApiError(404, 'User not found');
    return apiJson({ favorites: user.favoriteExercises || [] });
  } catch (error) { return apiError(error, 'Failed to retrieve favorites'); }
}

export async function POST(request) {
  try {
    const auth = await verifyAuth();
    if (!auth.isAuthenticated) throw new ApiError(401, 'Authentication required');
    const data = favoriteInput(await readJson(request));
    await dbConnect();
    return apiJson(await addFavorite(auth.userId, data));
  } catch (error) { return apiError(error, 'Failed to add exercise to favorites'); }
}
