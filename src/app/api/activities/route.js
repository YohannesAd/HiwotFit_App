import dbConnect from '@/lib/db/connect';
import UserActivity from '@/lib/db/models/UserActivity';
import { getCurrentUser } from '@/lib/auth/jwt';
import { apiJson, apiError, ApiError } from '@/lib/api/http';
import { pagination, paginationInfo, choice } from '@/lib/api/validation';
import { ACTIVITY_TYPES } from '@/lib/domain/constants';

export async function GET(request) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Unauthorized');
    const { searchParams } = new URL(request.url);
    const page = pagination(searchParams, 20);
    const query = { userId: user.id };
    if (searchParams.has('type')) {
      if (searchParams.getAll('type').length !== 1) throw new ApiError(400, 'Invalid activity type');
      query.activityType = choice(searchParams.get('type'), ACTIVITY_TYPES, 'activity type');
    }
    await dbConnect();
    const [activities, total] = await Promise.all([
      UserActivity.find(query).select('activityType title description createdAt metadata relatedId relatedType').lean().sort({ createdAt: -1, _id: -1 }).limit(page.limit).skip(page.skip),
      UserActivity.countDocuments(query),
    ]);
    return apiJson({ activities: activities.map(activity => ({
      id: activity._id, type: activity.activityType, title: activity.title,
      description: activity.description, date: activity.createdAt, metadata: activity.metadata,
      relatedId: activity.relatedId ?? null, relatedType: activity.relatedType ?? null,
    })), pagination: paginationInfo(page, total, activities.length) });
  } catch (error) { return apiError(error, 'Error fetching user activities'); }
}
