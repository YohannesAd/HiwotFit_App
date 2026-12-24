import { createHash } from 'node:crypto';
import UserActivity from '../db/models/UserActivity.js';

// Feed entries are auxiliary. A failed feed write must not turn an already
// completed primary mutation into a 500 and encourage duplicate client retries.
export async function recordActivity(userId, activity) {
  const creation = ['workout_completed', 'calorie_calculation_created'].includes(activity.activityType);
  const identity = creation && activity.relatedId ? createHash('sha256')
    .update(JSON.stringify([String(userId), activity.activityType, String(activity.relatedId)]))
    .digest('hex').slice(0, 24) : null;
  try {
    await UserActivity.create({ ...activity, userId, ...(identity ? { _id: identity } : {}) });
    return true;
  } catch (error) {
    // Immutable creation events are retried under the same _id. The built-in
    // unique primary index enforces this without adding a production index.
    if (identity && error.code === 11000 && String(error.keyValue?._id) === identity) return true;
    console.error('Activity feed write failed', { type: 'activity_write_failed' });
    return false;
  }
}
