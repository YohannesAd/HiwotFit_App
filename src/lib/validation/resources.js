import { ApiError } from '../api/http.js';
import { object, text, number, choice, array, date } from '../api/validation.js';
import { CALORIE_CHOICES, MUSCLE_GROUPS } from '../domain/constants.js';
import { getNoteContentError } from '../../utils/noteContent.js';
import { calculateCalories } from '../calories/calculate.js';

export function noteInput(data) {
  object(data);
  const title = text(data.title, 'title', { min: 1, max: 200 });
  // Content must retain its original whitespace and embedded media representation.
  const error = getNoteContentError(data.content);
  if (error) throw new ApiError(400, error);
  const tags = array(data.tags ?? [], 'tags').map(tag => text(tag, 'tag', { max: 50 }));
  const attachments = array(data.attachments ?? [], 'attachments').map(item => {
    object(item, 'Attachment');
    const attachment = {
      fileName: text(item.fileName, 'attachment fileName', { min: 1 }),
      fileType: text(item.fileType, 'attachment fileType', { min: 1 }),
      fileSize: number(item.fileSize, 'attachment fileSize', { min: 0, integer: true }),
      fileData: text(item.fileData, 'attachment fileData', { min: 1, trim: false }),
    };
    // The edit screen resubmits existing attachment IDs and upload timestamps.
    if (item._id !== undefined) {
      if (typeof item._id !== 'string' || !/^[a-f0-9]{24}$/i.test(item._id)) throw new ApiError(400, 'Invalid attachment ID');
      attachment._id = item._id;
    }
    if (item.uploadedAt !== undefined) attachment.uploadedAt = date(item.uploadedAt, 'attachment uploadedAt');
    return attachment;
  });
  return { title, content: data.content, tags, attachments };
}

export function workoutInput(data) {
  object(data);
  const startTime = date(data.startTime, 'startTime');
  const endTime = date(data.endTime, 'endTime');
  const duration = Math.round((endTime - startTime) / 60000);
  if (endTime <= startTime || duration < 1) throw new ApiError(400, 'End time must be after start time by at least half a minute');
  const exercises = array(data.exercises ?? [], 'exercises').map(item => {
    object(item, 'Exercise');
    const exercise = {
      exerciseId: text(item.exerciseId, 'exerciseId', { min: 1 }),
      title: text(item.title, 'exercise title', { min: 1 }),
      category: text(item.category, 'exercise category', { min: 1 }),
    };
    for (const field of ['sets', 'reps', 'weight', 'duration']) {
      exercise[field] = number(item[field] ?? 0, 'exercise ' + field, { min: 0, integer: ['sets', 'reps'].includes(field) });
    }
    exercise.weightUnit = choice(item.weightUnit ?? 'kg', ['kg', 'lb'], 'exercise weightUnit');
    exercise.notes = text(item.notes ?? '', 'exercise notes', { trim: false });
    return exercise;
  });
  if (data.completed !== undefined && typeof data.completed !== 'boolean') throw new ApiError(400, 'completed must be a boolean');
  return {
    name: text(data.name, 'workout name', { min: 1 }),
    primaryMuscleGroup: choice(data.primaryMuscleGroup, MUSCLE_GROUPS, 'primaryMuscleGroup'),
    startTime, endTime, duration, exercises,
    caloriesBurned: number(data.caloriesBurned ?? 0, 'caloriesBurned', { min: 0 }),
    notes: text(data.notes ?? '', 'notes', { trim: false }), completed: data.completed ?? true,
  };
}

export function calorieInput(data, partial = false) {
  object(data);
  const result = {};
  if (!partial || data.personalInfo !== undefined) {
    const source = object(data.personalInfo, 'personalInfo');
    const personalInfo = {
      age: number(source.age, 'age', { min: 1, max: 120 }),
      weight: number(source.weight, 'weight', { min: 1 }),
      height: number(source.height, 'height', { min: 1 }),
    };
    for (const [field, values] of Object.entries(CALORIE_CHOICES)) personalInfo[field] = choice(source[field], values, field);
    result.personalInfo = personalInfo;
  }
  if (data.results !== undefined) {
    const source = object(data.results, 'results');
    const results = {};
    for (const field of ['calorieNeed', 'protein', 'carbs', 'fat']) results[field] = number(source[field], field);
    for (const field of ['maintenanceCalories', 'activityCalories', 'bmr', 'tdee', 'calorieBurn']) {
      if (source[field] !== undefined) results[field] = number(source[field], field);
    }
    if (source.deficitInfo !== undefined) results.deficitInfo = text(source.deficitInfo, 'deficitInfo', { trim: false });
    result.results = results;
  }
  if (result.personalInfo) {
    try { result.results = calculateCalories(result.personalInfo); }
    catch { throw new ApiError(400, 'Invalid calculation measurements'); }
  }
  if (!partial || data.notes !== undefined) result.notes = text(data.notes ?? '', 'notes', { trim: false });
  if (partial && data.date !== undefined) result.date = date(data.date, 'date');
  if (!Object.keys(result).length) throw new ApiError(400, 'No calculation fields supplied');
  return result;
}

export function favoriteInput(data) {
  object(data);
  return Object.fromEntries(['exerciseId', 'title', 'category', 'path', 'embedUrl'].map(field =>
    [field, text(data[field], field, { min: 1 })]));
}
