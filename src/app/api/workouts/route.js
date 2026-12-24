import dbConnect from '@/lib/db/connect';
import WorkoutSession from '@/lib/db/models/WorkoutSession';
import { getCurrentUser } from '@/lib/auth/jwt';
import { apiJson, apiError, ApiError } from '@/lib/api/http';
import { readJson, pagination, paginationInfo } from '@/lib/api/validation';
import { workoutInput } from '@/lib/validation/resources';
import { recordActivity } from '@/lib/services/activities';

export async function GET(request) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Unauthorized');
    const page = pagination(new URL(request.url).searchParams, 10);
    const query = { userId: user.id };
    await dbConnect();
    const [workouts, total] = await Promise.all([
      WorkoutSession.find(query).sort({ createdAt: -1, _id: -1 }).limit(page.limit).skip(page.skip),
      WorkoutSession.countDocuments(query),
    ]);
    return apiJson({ workouts, pagination: paginationInfo(page, total, workouts.length) });
  } catch (error) { return apiError(error, 'Error fetching workout sessions'); }
}

export async function POST(request) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Unauthorized');
    const data = workoutInput(await readJson(request));
    await dbConnect();
    const workout = await WorkoutSession.create({ ...data, userId: user.id });
    if (data.completed) await recordActivity(user.id, {
      activityType: 'workout_completed', title: 'Completed ' + data.name,
      description: 'Finished a ' + data.duration + '-minute ' + data.primaryMuscleGroup + ' workout',
      relatedId: workout._id, relatedType: 'WorkoutSession',
      metadata: { workoutName: data.name, primaryMuscleGroup: data.primaryMuscleGroup,
        duration: data.duration, caloriesBurned: data.caloriesBurned, exerciseCount: data.exercises.length },
    });
    return apiJson({ message: 'Workout session saved successfully', workout }, 201);
  } catch (error) { return apiError(error, 'Error saving workout session'); }
}
