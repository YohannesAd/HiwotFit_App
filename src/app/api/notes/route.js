import dbConnect from '@/lib/db/connect';
import Note from '@/lib/db/models/Note';
import { getCurrentUser } from '@/lib/auth/jwt';
import { apiJson, apiError, ApiError } from '@/lib/api/http';
import { readJson } from '@/lib/api/validation';
import { noteInput } from '@/lib/validation/resources';
import { validateNoteMedia } from '@/lib/media/validation';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Authentication required');
    await dbConnect();
    const notes = await Note.find({ userId: user.id, isArchived: false })
      .sort({ createdAt: -1, _id: -1 }).select('title content tags attachments._id attachments.fileName attachments.fileType attachments.fileSize attachments.uploadedAt createdAt updatedAt');
    return apiJson(notes);
  } catch (error) { return apiError(error, 'Failed to fetch notes'); }
}

export async function POST(request) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Authentication required');
    const data = noteInput(await readJson(request));
    try { validateNoteMedia(data); }
    catch (error) { throw new ApiError(400, error.message); }
    await dbConnect();
    const note = await Note.create({ ...data, userId: user.id });
    return apiJson({ _id: note._id, title: note.title, content: note.content, tags: note.tags,
      attachments: note.attachments, createdAt: note.createdAt, updatedAt: note.updatedAt }, 201);
  } catch (error) { return apiError(error, 'Failed to create note'); }
}
