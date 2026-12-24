/**
 * UserActivity Model
 * 
 * Defines the schema for tracking all user activities across the app.
 * This creates a unified activity feed for the home page.
 */

import mongoose from 'mongoose';
import { ACTIVITY_TYPES, MUSCLE_GROUPS, CALORIE_CHOICES } from '../../domain/constants.js';
import { finiteNumber, wholeCount } from '../validators.js';

// Define the schema for the UserActivity model
const UserActivitySchema = new mongoose.Schema({
  // Reference to the User model
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  
  // Type of activity
  activityType: {
    type: String,
    required: true,
    enum: ACTIVITY_TYPES,
  },
  
  // Activity title/description
  title: {
    type: String,
    required: true,
  },
  
  // Detailed description of the activity
  description: {
    type: String,
    default: '',
  },
  
  // Reference to related data (workout session, calculation, etc.)
  relatedId: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'relatedType',
    default: null,
  },
  
  // Type of related data for proper referencing
  relatedType: {
    type: String,
    enum: ['WorkoutSession', 'CalorieCalculation', 'User', null],
    default: null,
  },
  
  // Additional metadata specific to the activity type
  metadata: {
    // For workouts
    workoutName: String,
    primaryMuscleGroup: String,
    duration: { type: Number, min: 1, validate: finiteNumber },
    caloriesBurned: { type: Number, min: 0, validate: finiteNumber },
    exerciseCount: { type: Number, min: 0, validate: wholeCount },
    
    // For favorites
    exerciseTitle: String,
    exerciseCategory: String,
    
    // For calorie calculations
    calorieNeed: { type: Number, min: 0, validate: finiteNumber },
    goal: String,
    
    // For profile updates
    fieldsUpdated: { type: [String], default: undefined },
  },
  
  // When the activity occurred
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// This runs on writes, not hydration: existing activity history remains readable.
UserActivitySchema.pre('validate', function() {
  const type = this.activityType;
  const metadata = this.metadata;
  const fields = {
    workout_completed: ['workoutName', 'primaryMuscleGroup', 'duration', 'caloriesBurned', 'exerciseCount'],
    favorite_added: ['exerciseTitle', 'exerciseCategory'], favorite_removed: ['exerciseTitle', 'exerciseCategory'],
    calorie_calculation_created: ['calorieNeed', 'goal'], calorie_calculation_updated: ['calorieNeed', 'goal'],
    profile_updated: ['fieldsUpdated'], account_created: [],
  }[type];
  if (!fields) return;
  const expected = type === 'workout_completed' ? 'WorkoutSession' : type.startsWith('calorie_calculation_') ? 'CalorieCalculation'
    : ['profile_updated', 'account_created'].includes(type) ? 'User' : null;
  if (this.relatedType !== expected || (expected ? !this.relatedId : this.relatedId != null)) {
    this.invalidate('relatedId', 'Activity relationship is inconsistent');
  }
  if (expected === 'User' && this.relatedId?.toString() !== this.userId?.toString()) this.invalidate('relatedId', 'Activity must reference its owner');
  for (const field of fields) {
    const value = metadata?.[field];
    if (value == null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.length)) {
      this.invalidate('metadata.' + field, 'Required activity metadata is missing');
    }
  }
  const present = (metadata?.toObject ? metadata.toObject() : metadata) || {};
  for (const [field, value] of Object.entries(present)) {
    if (value !== undefined && !fields.includes(field)) this.invalidate('metadata.' + field, 'Metadata does not match the activity type');
  }
  if (type === 'workout_completed' && !MUSCLE_GROUPS.includes(metadata?.primaryMuscleGroup)) this.invalidate('metadata.primaryMuscleGroup', 'Invalid muscle group');
  if (type.startsWith('calorie_calculation_') && !CALORIE_CHOICES.goal.includes(metadata?.goal)) this.invalidate('metadata.goal', 'Invalid goal');
  if (type === 'profile_updated' && metadata?.fieldsUpdated?.some(field => !['name', 'username', 'profilePicture'].includes(field))) this.invalidate('metadata.fieldsUpdated', 'Invalid profile field');
});

// Add indexes for better query performance
UserActivitySchema.index({ userId: 1, createdAt: -1 });
UserActivitySchema.index({ userId: 1, activityType: 1, createdAt: -1 });

// Check if model already exists to prevent recompilation during hot reloads
const UserActivity = mongoose.models.UserActivity || 
  mongoose.model('UserActivity', UserActivitySchema);

export default UserActivity;
