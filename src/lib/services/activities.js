import UserActivity from '../db/models/UserActivity.js';

// Feed entries are auxiliary. A failed feed write must not turn an already
// completed primary mutation into a 500 and encourage duplicate client retries.
export async function recordActivity(userId, activity) {
  try {
    await UserActivity.create({ ...activity, userId });
    return true;
  } catch {
    console.error('Activity feed write failed', { type: 'activity_write_failed' });
    return false;
  }
}
