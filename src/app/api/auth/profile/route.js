import { readJson } from '@/lib/api/validation';
import dbConnect from '@/lib/db/connect';
import User from '@/lib/db/models/User';
import { getCurrentUser } from '@/lib/auth/jwt';
import { authJson, authError, publicUser } from '@/lib/auth/http';

export async function PUT(request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) return authJson({ error: 'Unauthorized' }, 401);
    const data = await readJson(request);
    const updates = {};
    for (const field of ['name', 'username', 'profilePicture']) {
      if (data?.[field] === undefined) continue;
      if (typeof data[field] !== 'string') return authJson({ error: 'Invalid profile fields' }, 400);
      updates[field] = field === 'profilePicture' ? data[field] : data[field].trim();
    }
    if (('name' in updates && (!updates.name || updates.name.length > 100)) ||
        ('username' in updates && (updates.username.length < 3 || updates.username.length > 100)) ||
        (updates.profilePicture?.length > 2 * 1024 * 1024)) {
      return authJson({ error: 'Invalid profile fields' }, 400);
    }
    if (!Object.keys(updates).length) return authJson({ error: 'No profile fields supplied' }, 400);
    await dbConnect();
    const user = await User.findOneAndUpdate({ _id: currentUser.id }, { $set: updates }, { new: true, runValidators: true });
    if (!user) return authJson({ error: 'Unauthorized' }, 401);
    return authJson({ message: 'Profile updated successfully', user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000 || error.name === 'ValidationError') {
      return authJson({ error: 'Unable to use these profile details' }, 400);
    }
    return authError(error, 'An error occurred while updating profile');
  }
}
