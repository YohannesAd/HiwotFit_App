import dbConnect from '@/lib/db/connect';
import Note from '@/lib/db/models/Note';
import { getCurrentUser } from '@/lib/auth/jwt';
import { apiJson, apiError, ApiError } from '@/lib/api/http';
import { objectId, readJson } from '@/lib/api/validation';
import { noteInput } from '@/lib/validation/resources';

export async function GET(request, { params }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Authentication required');
    const id = objectId((await params).id, 'note');
    await dbConnect();
    const note = await Note.findOne({ _id: id, userId: user.id, isArchived: false });
    if (!note) throw new ApiError(404, 'Note not found');
    return apiJson(note);
  } catch (error) { return apiError(error, 'Failed to fetch note'); }
}

export async function PUT(request, { params }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Authentication required');
    const id = objectId((await params).id, 'note');
    const data = noteInput(await readJson(request));
    await dbConnect();
    const note = await Note.findOneAndUpdate({ _id: id, userId: user.id, isArchived: false },
      { $set: { ...data, updatedAt: new Date() } }, { new: true, runValidators: true });
    if (!note) throw new ApiError(404, 'Note not found');
    return apiJson(note);
  } catch (error) { return apiError(error, 'Failed to update note'); }
}

export async function DELETE(request, { params }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Authentication required');
    const id = objectId((await params).id, 'note');
    await dbConnect();
    const note = await Note.findOneAndDelete({ _id: id, userId: user.id });
    if (!note) throw new ApiError(404, 'Note not found');
    return apiJson({ message: 'Note deleted successfully' });
  } catch (error) { return apiError(error, 'Failed to delete note'); }
}
