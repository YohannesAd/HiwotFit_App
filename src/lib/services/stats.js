import mongoose from 'mongoose';
import User from '../db/models/User.js';
import WorkoutSession from '../db/models/WorkoutSession.js';
import CalorieCalculation from '../db/models/CalorieCalculation.js';
import { ApiError } from '../api/http.js';

export function statisticsDates(now) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const week = new Date(today);
  week.setDate(week.getDate() - week.getDay());
  // Derive the month independently: the week's Sunday can be in the prior month.
  const month = new Date(today.getFullYear(), today.getMonth(), 1);
  return { today, week, month };
}

function dayKey(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function calculateStreak(days, now) {
  const dates = new Set(days.map(day => day._id));
  const cursor = statisticsDates(now).today;
  if (!dates.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  // Calendar subtraction also handles daylight-saving transitions correctly.
  while (dates.has(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export async function getStatistics(userId, now = new Date()) {
  const owner = new mongoose.Types.ObjectId(userId);
  const { week, month } = statisticsDates(now);
  const within = since => ({ $and: [{ $gte: ['$createdAt', since] }, { $lte: ['$createdAt', now] }] });
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [user, workoutResults, calorieCount, latestCalculation] = await Promise.all([
    User.findById(userId).select('favoriteExercises._id').lean(),
    WorkoutSession.aggregate([
      { $match: { userId: owner } },
      { $project: { createdAt: 1, name: 1, primaryMuscleGroup: 1, duration: 1, caloriesBurned: 1 } },
      { $facet: {
        summary: [{ $group: {
          _id: null, total: { $sum: 1 },
          thisWeek: { $sum: { $cond: [within(week), 1, 0] } },
          thisMonth: { $sum: { $cond: [within(month), 1, 0] } },
          totalTime: { $sum: '$duration' }, totalCaloriesBurned: { $sum: '$caloriesBurned' },
        } }],
        byMuscleGroup: [{ $group: { _id: '$primaryMuscleGroup', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }],
        recent: [{ $sort: { createdAt: -1, _id: -1 } }, { $limit: 5 }, { $project: { name: 1, primaryMuscleGroup: 1, duration: 1, caloriesBurned: 1, createdAt: 1 } }],
        days: [
          { $match: { createdAt: { $type: 'date', $lte: now } } },
          { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone } } } },
        ],
      } },
    ]),
    CalorieCalculation.countDocuments({ userId }),
    // Hydration preserves defaults on older calculation records in the public response.
    CalorieCalculation.findOne({ userId }).sort({ date: -1, _id: -1 }),
  ]);
  if (!user) throw new ApiError(404, 'User not found');
  const workouts = workoutResults[0] || {};
  const summary = workouts.summary?.[0] || {};
  return {
    workouts: {
      total: summary.total || 0, thisWeek: summary.thisWeek || 0, thisMonth: summary.thisMonth || 0,
      totalTime: summary.totalTime || 0, totalCaloriesBurned: summary.totalCaloriesBurned || 0,
      currentStreak: calculateStreak(workouts.days || [], now), byMuscleGroup: workouts.byMuscleGroup || [],
    },
    favorites: { total: user.favoriteExercises?.length || 0 },
    calories: { calculationsCount: calorieCount, latest: latestCalculation },
    recentActivity: { workouts: (workouts.recent || []).map(workout => ({
      id: workout._id, name: workout.name, muscleGroup: workout.primaryMuscleGroup,
      duration: workout.duration, caloriesBurned: workout.caloriesBurned, date: workout.createdAt,
    })) },
  };
}
