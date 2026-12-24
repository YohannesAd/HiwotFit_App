/**
 * User Model
 *
 * Defines the schema for user data in MongoDB.
 * Includes fields for authentication and user information.
 */

import mongoose from 'mongoose';
import { EMAIL_PATTERN } from '../../email/address.js';

// Define the schema for the User model
const UserSchema = new mongoose.Schema({
  // Username must be unique
  username: {
    type: String,
    required: [true, 'Please provide a username'],
    unique: true,
    trim: true,
    minlength: [3, 'Username must be at least 3 characters long'],
  },

  // Email must be unique
  email: {
    type: String,
    required: [true, 'Please provide an email'],
    unique: true,
    match: [EMAIL_PATTERN, 'Please provide a valid email address'],
    lowercase: true,
    trim: true,
  },

  // Password will be hashed before saving
  password: {
    type: String,
    select: false,
    required: [true, 'Please provide a password'],
    minlength: [6, 'Password must be at least 6 characters long'],
  },

  // User's display name
  name: {
    type: String,
    required: [true, 'Please provide a name'],
    trim: true,
  },

  // User's profile picture (stored as base64 string)
  profilePicture: {
    type: String,
    default: '',
  },

  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now,
  },

  lastLogin: {
    type: Date,
    default: Date.now,
  },

  // Password reset fields
  resetPasswordCode: {
    type: String,
    select: false, // Legacy plaintext codes are never accepted by the reset flow.
  },

  resetPasswordExpires: {
    type: Date,
    select: false,
  },

  resetPasswordCodeHash: { type: String, select: false },
  resetPasswordAttempts: { type: Number, select: false },
  resetPasswordTokenHash: { type: String, select: false },
  resetPasswordTokenExpires: { type: Date, select: false },
  // Missing on existing accounts means version 0; no data migration is needed.
  authVersion: { type: Number },

  // Favorite exercises
  favoriteExercises: [{
    exerciseId: {
      type: String,
      required: true
    },
    title: {
      type: String,
      required: true
    },
    category: {
      type: String,
      required: true
    },
    path: {
      type: String,
      required: true
    },
    embedUrl: {
      type: String,
      required: true
    },
    addedAt: {
      type: Date,
      default: Date.now
    }
  }],
});

// Check if model already exists to prevent recompilation during hot reloads
const User = mongoose.models.User || mongoose.model('User', UserSchema);

export default User;
