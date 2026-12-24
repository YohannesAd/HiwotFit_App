import dbConnect from '@/lib/db/connect';
import { getCurrentUser } from '@/lib/auth/jwt';
import { apiJson, apiError, ApiError } from '@/lib/api/http';
import { getStatistics } from '@/lib/services/stats';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Unauthorized');
    await dbConnect();
    return apiJson({ stats: await getStatistics(user.id) });
  } catch (error) { return apiError(error, 'Error fetching user statistics'); }
}
