import User from '../db/models/User.js';
import { ApiError } from '../api/http.js';
import { recordActivity } from './activities.js';

export async function addFavorite(userId, data) {
  const favorite = { ...data, addedAt: new Date() };
  // The predicate and push occur atomically; concurrent additions cannot duplicate
  // the same exercise and unrelated favorites cannot overwrite each other.
  const user = await User.findOneAndUpdate({
    _id: userId, 'favoriteExercises.exerciseId': { $ne: data.exerciseId },
  }, { $push: { favoriteExercises: favorite } }, { new: true, runValidators: true }).select({ favoriteExercises: { $elemMatch: { exerciseId: data.exerciseId } } }).lean();
  if (!user) {
    if (!await User.exists({ _id: userId })) throw new ApiError(404, 'User not found');
    return { message: 'Exercise already in favorites' };
  }
  await recordActivity(userId, {
    activityType: 'favorite_added', title: 'Added ' + data.title + ' to favorites',
    description: 'Added ' + data.category + ' exercise to favorites',
    metadata: { exerciseTitle: data.title, exerciseCategory: data.category },
  });
  return { message: 'Exercise added to favorites', favorite: user.favoriteExercises.find(item => item.exerciseId === data.exerciseId) };
}

export async function removeFavorite(userId, exerciseId) {
  // Return the matching pre-update element for the feed, while $pull changes
  // only the requested favorite. No stale array is saved back to the account.
  const user = await User.findOneAndUpdate({
    _id: userId, 'favoriteExercises.exerciseId': exerciseId,
  }, { $pull: { favoriteExercises: { exerciseId } } }, { new: false, runValidators: true })
    .select({ favoriteExercises: { $elemMatch: { exerciseId } } }).lean();
  if (!user) {
    if (!await User.exists({ _id: userId })) throw new ApiError(404, 'User not found');
    throw new ApiError(404, 'Exercise not found in favorites');
  }
  const favorite = user.favoriteExercises.find(item => item.exerciseId === exerciseId);
  await recordActivity(userId, {
    activityType: 'favorite_removed', title: 'Removed ' + favorite.title + ' from favorites',
    description: 'Removed ' + favorite.category + ' exercise from favorites',
    metadata: { exerciseTitle: favorite.title, exerciseCategory: favorite.category },
  });
  return { message: 'Exercise removed from favorites' };
}
