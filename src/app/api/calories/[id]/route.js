import dbConnect from '@/lib/db/connect';
import CalorieCalculation from '@/lib/db/models/CalorieCalculation';
import { getCurrentUser } from '@/lib/auth/jwt';
import { apiJson, apiError, ApiError } from '@/lib/api/http';
import { objectId, readJson } from '@/lib/api/validation';
import { calorieInput } from '@/lib/validation/resources';
import { calculateCalories } from '@/lib/calories/calculate';

export async function GET(request, { params }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Unauthorized');
    const id = objectId((await params).id, 'calculation');
    await dbConnect();
    const calculation = await CalorieCalculation.findOne({ _id: id, userId: user.id });
    if (!calculation) throw new ApiError(404, 'Calculation not found');
    return apiJson(calculation);
  } catch (error) { return apiError(error, 'Error fetching calculation'); }
}

export async function PUT(request, { params }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Unauthorized');
    const id = objectId((await params).id, 'calculation');
    const data = calorieInput(await readJson(request), true);
    let snapshot;
    await dbConnect();
    if (data.results && !data.personalInfo) {
      const existing = await CalorieCalculation.findOne({ _id: id, userId: user.id }).select('personalInfo');
      if (!existing) throw new ApiError(404, 'Calculation not found');
      try { data.results = calculateCalories(existing.personalInfo); }
      catch { throw new ApiError(400, 'Invalid stored calculation measurements'); }
      // Match the measurements used for this calculation to prevent a concurrent
      // input change from leaving results computed from stale values.
      snapshot = existing.personalInfo.toObject?.() || existing.personalInfo;
    }
    const filter = { _id: id, userId: user.id };
    if (snapshot) for (const [field, value] of Object.entries(snapshot)) filter['personalInfo.' + field] = value;
    const calculation = await CalorieCalculation.findOneAndUpdate(filter,
      { $set: data }, { new: true, runValidators: true });
    if (!calculation) throw new ApiError(snapshot ? 409 : 404, snapshot ? 'Calculation changed. Reload and try again.' : 'Calculation not found');
    return apiJson({ message: 'Calculation updated successfully', calculation });
  } catch (error) { return apiError(error, 'Error updating calculation'); }
}

export async function DELETE(request, { params }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Unauthorized');
    const id = objectId((await params).id, 'calculation');
    await dbConnect();
    const calculation = await CalorieCalculation.findOneAndDelete({ _id: id, userId: user.id });
    if (!calculation) throw new ApiError(404, 'Calculation not found');
    return apiJson({ message: 'Calculation deleted successfully' });
  } catch (error) { return apiError(error, 'Error deleting calculation'); }
}
