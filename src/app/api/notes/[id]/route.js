import dbConnect from '@/lib/db/connect';
import Note from '@/lib/db/models/Note';
import { getCurrentUser } from '@/lib/auth/jwt';
import { apiJson, apiError, ApiError } from '@/lib/api/http';
import { objectId, readJson } from '@/lib/api/validation';
import { noteInput } from '@/lib/validation/resources';
import { validateNoteMedia } from '@/lib/media/validation';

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
    const body = await readJson(request);
    const data = noteInput(body);
    if (!Object.hasOwn(body, 'attachments')) delete data.attachments;
    if (!Object.hasOwn(body, 'tags')) delete data.tags;
    await dbConnect();
    const previous = await Note.findOne({ _id: id, userId: user.id, isArchived: false })
      .select('content attachments updatedAt __v').lean();
    if (!previous) throw new ApiError(404, 'Note not found');
    try { validateNoteMedia({ ...data, attachments: data.attachments ?? previous.attachments ?? [] }, previous); }
    catch (error) { throw new ApiError(400, error.message); }
    const note = await Note.findOneAndUpdate({ _id: id, userId: user.id, isArchived: false,
      updatedAt: previous.updatedAt ?? { $exists: false }, __v: previous.__v ?? { $exists: false } },
      { $set: { ...data, updatedAt: new Date() }, $inc: { __v: 1 } }, { new: true, runValidators: true });
    if (!note) throw new ApiError(409, 'Note changed. Reload and try again.');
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
