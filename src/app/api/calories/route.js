import dbConnect from '@/lib/db/connect';
import CalorieCalculation from '@/lib/db/models/CalorieCalculation';
import { getCurrentUser } from '@/lib/auth/jwt';
import { apiJson, apiError, ApiError } from '@/lib/api/http';
import { readJson } from '@/lib/api/validation';
import { calorieInput } from '@/lib/validation/resources';
import { recordActivity } from '@/lib/services/activities';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Unauthorized');
    await dbConnect();
    return apiJson(await CalorieCalculation.find({ userId: user.id }).sort({ date: -1, _id: -1 }));
  } catch (error) { return apiError(error, 'Error fetching calculations'); }
}

export async function POST(request) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Unauthorized');
    const data = calorieInput(await readJson(request));
    await dbConnect();
    const calculation = await CalorieCalculation.create({ ...data, userId: user.id });
    await recordActivity(user.id, {
      activityType: 'calorie_calculation_created', title: 'Created new calorie calculation',
      description: 'Calculated daily calorie need: ' + data.results.calorieNeed + ' calories for ' + data.personalInfo.goal + ' goal',
      relatedId: calculation._id, relatedType: 'CalorieCalculation',
      metadata: { calorieNeed: data.results.calorieNeed, goal: data.personalInfo.goal },
    });
    return apiJson({ message: 'Calculation saved successfully', calculation }, 201);
  } catch (error) { return apiError(error, 'Error saving calculation'); }
}
