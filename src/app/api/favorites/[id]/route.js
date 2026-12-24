import dbConnect from '@/lib/db/connect';
import { verifyAuth } from '@/lib/auth/auth';
import { apiJson, apiError, ApiError } from '@/lib/api/http';
import { text } from '@/lib/api/validation';
import { removeFavorite } from '@/lib/services/favorites';

export async function DELETE(request, { params }) {
  try {
    const auth = await verifyAuth();
    if (!auth.isAuthenticated) throw new ApiError(401, 'Authentication required');
    // Exercise IDs are application strings, not MongoDB ObjectIds.
    const id = text((await params).id, 'exercise ID', { min: 1 });
    await dbConnect();
    return apiJson(await removeFavorite(auth.userId, id));
  } catch (error) { return apiError(error, 'Failed to remove exercise from favorites'); }
}
