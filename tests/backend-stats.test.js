import test from 'node:test';
import assert from 'node:assert/strict';
import { backendFixture } from './helpers/backend.js';
import { userId, otherId } from './helpers/security.js';

const f = backendFixture();
const { statisticsDates, calculateStreak } = await f.loader.load('src/lib/services/stats.js');

test('statistics use independent midnight boundaries when a week crosses a month or year', () => {
  for (const [year, month, day] of [[2026, 3, 1], [2027, 0, 1]]) {
    const now = new Date(year, month, day, 17, 30);
    const original = now.getTime();
    const dates = statisticsDates(now);
    assert.equal(now.getTime(), original);
    assert.equal(dates.week.getDay(), 0);
    assert.equal(dates.week.getHours(), 0);
    assert.equal(dates.month.getMonth(), month);
    assert.equal(dates.month.getFullYear(), year);
    assert.equal(dates.month.getDate(), 1);
    assert.equal(dates.month.getHours(), 0);
    assert.equal(dates.today.getDate(), day);
  }
});

test('streaks handle today, yesterday, duplicate days, gaps, leap days and future dates', () => {
  const now = new Date(2024, 2, 1, 12);
  const run = days => calculateStreak(days.map(_id => ({ _id })), now);
  assert.equal(run([]), 0);
  assert.equal(run(['2024-03-01', '2024-02-29', '2024-02-28']), 3);
  assert.equal(run(['2024-02-29', '2024-02-28']), 2);
  assert.equal(run(['2024-03-01', '2024-03-01', '2024-02-29']), 2);
  assert.equal(run(['2024-03-01', '2024-02-28']), 1);
  assert.equal(run(['2024-02-28']), 0);
  assert.equal(run(['2024-03-02', '2024-03-01', '2024-02-29']), 2);
});

test('streaks use calendar days across daylight-saving changes', () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'America/Chicago';
    assert.equal(calculateStreak(['2026-03-09', '2026-03-08', '2026-03-07'].map(_id => ({ _id })), new Date('2026-03-09T17:00:00Z')), 3);
    assert.equal(calculateStreak(['2026-11-02', '2026-11-01', '2026-10-31'].map(_id => ({ _id })), new Date('2026-11-02T18:00:00Z')), 3);
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test('statistics preserve the response contract using four scoped data queries', async () => {
  const fixture = backendFixture();
  const now = new Date(2026, 3, 1, 12);
  fixture.repositories.User.records[0].favoriteExercises = [{ exerciseId: 'x' }, { exerciseId: 'y' }];
  fixture.repositories.WorkoutSession.aggregate = async pipeline => {
    fixture.repositories.WorkoutSession.calls.push({ pipeline });
    return [{
      summary: [{ total: 4, thisWeek: 2, thisMonth: 1, totalTime: 120, totalCaloriesBurned: 500 }],
      byMuscleGroup: [{ _id: 'chest', count: 4 }], days: [{ _id: '2026-04-01' }, { _id: '2026-03-31' }],
      recent: [{ _id: otherId, name: 'Workout', primaryMuscleGroup: 'chest', duration: 30, caloriesBurned: 100, createdAt: now }],
    }];
  };
  fixture.repositories.CalorieCalculation.records.push(
    { _id: otherId, userId, notes: 'Latest', date: now },
    { _id: 'older-a', userId, date: new Date('2025-01-01') },
    { _id: 'older-b', userId, date: new Date('2025-01-02') },
  );
  const service = await fixture.loader.load('src/lib/services/stats.js');
  const result = await service.getStatistics(userId, now);
  assert.deepEqual(result.workouts, { total: 4, thisWeek: 2, thisMonth: 1, totalTime: 120, totalCaloriesBurned: 500, currentStreak: 2, byMuscleGroup: [{ _id: 'chest', count: 4 }] });
  assert.equal(result.favorites.total, 2);
  assert.equal(result.calories.calculationsCount, 3);
  assert.equal(result.calories.latest.notes, 'Latest');
  assert.deepEqual(result.recentActivity.workouts[0], { id: otherId, name: 'Workout', muscleGroup: 'chest', duration: 30, caloriesBurned: 100, date: now });
  assert.equal(fixture.repositories.User.calls.length, 1);
  assert.equal(fixture.repositories.WorkoutSession.calls.length, 1);
  assert.equal(fixture.repositories.CalorieCalculation.calls.length, 2);
  const pipeline = fixture.repositories.WorkoutSession.calls[0].pipeline;
  assert.equal(String(pipeline[0].$match.userId), userId);
  for (const call of fixture.repositories.CalorieCalculation.calls) assert.equal(call.query.userId, userId);
  const facet = pipeline.find(stage => stage.$facet).$facet;
  const group = facet.summary[0].$group;
  assert.equal(group.thisMonth.$sum.$cond[0].$and[0].$gte[1].getMonth(), 3);
  assert.equal(group.thisWeek.$sum.$cond[0].$and[0].$gte[1].getHours(), 0);
  assert.equal(facet.recent[1].$limit, 5);
  assert.equal(facet.days[0].$match.createdAt.$lte, now);
});

test('empty statistics return zeros, arrays and a null latest calculation', async () => {
  const fixture = backendFixture();
  const service = await fixture.loader.load('src/lib/services/stats.js');
  const result = await service.getStatistics(userId);
  assert.deepEqual(result.workouts, { total: 0, thisWeek: 0, thisMonth: 0, totalTime: 0, totalCaloriesBurned: 0, currentStreak: 0, byMuscleGroup: [] });
  assert.deepEqual(result.calories, { calculationsCount: 0, latest: null });
  assert.deepEqual(result.recentActivity.workouts, []);
});

test('statistics never silently treat failed reads as zero activity', async () => {
  const fixture = backendFixture();
  fixture.repositories.WorkoutSession.aggregate = async () => { throw new Error('unavailable'); };
  const service = await fixture.loader.load('src/lib/services/stats.js');
  await assert.rejects(service.getStatistics(userId), /unavailable/);
});
