/**
 * CalorieCalculation Model
 *
 * Defines the schema for storing user's calorie calculations.
 * Includes personal information, calculation results, and timestamps.
 */

import mongoose from 'mongoose';
import { CALORIE_CHOICES } from '../../domain/constants.js';
import { finiteNumber } from '../validators.js';

// Define the schema for the CalorieCalculation model
const CalorieCalculationSchema = new mongoose.Schema({
  // Reference to the User model
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },

  // When the calculation was created
  date: {
    type: Date,
    default: Date.now,
  },

  // User's personal information used for the calculation
  personalInfo: {
    age: {
      type: Number,
      validate: finiteNumber,
      required: true,
      min: [1, 'Age must be at least 1'],
      max: [120, 'Age must be less than 120'],
    },
    weight: {
      type: Number,
      validate: finiteNumber,
      required: true,
      min: [1, 'Weight must be at least 1'],
    },
    weightUnit: {
      type: String,
      required: true,
      enum: CALORIE_CHOICES.weightUnit,
    },
    height: {
      type: Number,
      validate: finiteNumber,
      required: true,
      min: [1, 'Height must be at least 1'],
    },
    heightUnit: {
      type: String,
      required: true,
      enum: CALORIE_CHOICES.heightUnit,
    },
    gender: {
      type: String,
      required: true,
      enum: CALORIE_CHOICES.gender,
    },
    activity: {
      type: String,
      required: true,
      enum: CALORIE_CHOICES.activity,
    },
    goal: {
      type: String,
      required: true,
      enum: CALORIE_CHOICES.goal,
    },
  },

  // Calculation results
  results: {
    calorieNeed: {
      type: Number,
      validate: finiteNumber,
      required: true,
    },
    maintenanceCalories: {
      type: Number,
      validate: finiteNumber,
      required: false,
      default: 0,
    },
    activityCalories: {
      type: Number,
      validate: finiteNumber,
      required: false,
      default: 0,
    },
    bmr: {
      type: Number,
      validate: finiteNumber,
      required: false,
      default: 0,
    },
    tdee: {
      type: Number,
      validate: finiteNumber,
      required: false,
      default: 0,
    },
    protein: {
      type: Number,
      validate: finiteNumber,
      required: true,
    },
    carbs: {
      type: Number,
      validate: finiteNumber,
      required: true,
    },
    fat: {
      type: Number,
      validate: finiteNumber,
      required: true,
    },
    deficitInfo: {
      type: String,
      required: false,
      default: '',
    },
    // Legacy field for backward compatibility
    calorieBurn: {
      type: Number,
      validate: finiteNumber,
      required: false,
      default: 0,
    },
  },

  // Optional notes about the calculation
  notes: {
    type: String,
    default: '',
  },
});

// Check if model already exists to prevent recompilation during hot reloads
const CalorieCalculation = mongoose.models.CalorieCalculation ||
  mongoose.model('CalorieCalculation', CalorieCalculationSchema);

export default CalorieCalculation;
