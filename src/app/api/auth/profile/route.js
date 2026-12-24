import { readJson } from '@/lib/api/validation';
import { ApiError } from '@/lib/api/http';
import { validateProfilePicture } from '@/lib/media/validation';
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
        ('username' in updates && (updates.username.length < 3 || updates.username.length > 100))) {
      return authJson({ error: 'Invalid profile fields' }, 400);
    }
    if (!Object.keys(updates).length) return authJson({ error: 'No profile fields supplied' }, 400);
    let legacyPicture;
    if ('profilePicture' in updates) {
      try { validateProfilePicture(updates.profilePicture); }
      catch (error) {
        await dbConnect();
        // Name edits may resend a legacy picture. Permit only an unchanged value
        // already stored on this authenticated account; never trust a client ID.
        if (!await User.exists({ _id: currentUser.id, profilePicture: updates.profilePicture })) throw new ApiError(400, error.message);
        legacyPicture = updates.profilePicture;
      }
    }
    await dbConnect();
    const filter = { _id: currentUser.id, ...(legacyPicture === undefined ? {} : { profilePicture: legacyPicture }) };
    const user = await User.findOneAndUpdate(filter, { $set: updates }, { new: true, runValidators: true });
    if (!user) return authJson({ error: legacyPicture === undefined ? 'Unauthorized' : 'Profile changed. Reload and try again.' }, legacyPicture === undefined ? 401 : 409);
    return authJson({ message: 'Profile updated successfully', user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000 || error.name === 'ValidationError') {
      return authJson({ error: 'Unable to use these profile details' }, 400);
    }
    return authError(error, 'An error occurred while updating profile');
  }
}
