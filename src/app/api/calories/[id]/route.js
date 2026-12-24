import dbConnect from '@/lib/db/connect';
import CalorieCalculation from '@/lib/db/models/CalorieCalculation';
import { getCurrentUser } from '@/lib/auth/jwt';
import { apiJson, apiError, ApiError } from '@/lib/api/http';
import { objectId, readJson } from '@/lib/api/validation';
import { calorieInput } from '@/lib/validation/resources';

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
    await dbConnect();
    const calculation = await CalorieCalculation.findOneAndUpdate({ _id: id, userId: user.id },
      { $set: data }, { new: true, runValidators: true });
    if (!calculation) throw new ApiError(404, 'Calculation not found');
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
