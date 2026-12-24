import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import dbConnect from '../db/connect.js';
import User from '../db/models/User.js';
import { getJwtSecret } from './config.js';
import { sendEmail } from '../email/sendEmail.js';

const RESET_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const resetFields = {
  resetPasswordCode: 1, resetPasswordCodeHash: 1, resetPasswordExpires: 1,
  resetPasswordAttempts: 1, resetPasswordTokenHash: 1, resetPasswordTokenExpires: 1,
};

export function resetTokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function codeHash(email, code) {
  // A keyed digest protects low-entropy codes if the database is disclosed.
  return createHmac('sha256', getJwtSecret()).update(JSON.stringify(['password-reset', email, code])).digest('hex');
}

export async function requestPasswordReset(email) {
  await dbConnect();
  const code = randomInt(100000, 1000000).toString();
  const user = await User.findOneAndUpdate({ email }, {
    $set: { resetPasswordCodeHash: codeHash(email, code), resetPasswordExpires: new Date(Date.now() + RESET_MS), resetPasswordAttempts: 0 },
    $unset: { resetPasswordCode: 1, resetPasswordTokenHash: 1, resetPasswordTokenExpires: 1 },
  }, { new: true }).select('email');
  if (!user) return;
  const delivered = await sendEmail({
    to: user.email,
    subject: 'Password Reset Verification Code',
    text: 'Your password reset verification code is: ' + code + '. This code will expire in 15 minutes. If you did not request it, ignore this email.',
    html: '<p>Your password reset verification code is: <strong>' + code + '</strong>.</p><p>This code expires in 15 minutes. If you did not request it, ignore this email.</p>',
  });
  if (!delivered) console.error('Password reset email could not be delivered.');
}

export async function verifyResetCode(email, code) {
  await dbConnect();
  // Reserve an attempt before comparison; concurrent requests cannot exceed five.
  const user = await User.findOneAndUpdate({
    email, resetPasswordCodeHash: { $type: 'string' },
    resetPasswordExpires: { $gt: new Date() }, resetPasswordAttempts: { $lt: MAX_ATTEMPTS },
  }, { $inc: { resetPasswordAttempts: 1 } }, { new: true }).select('+resetPasswordCodeHash');
  if (!user) return null;
  const expected = Buffer.from(user.resetPasswordCodeHash, 'hex');
  const actual = Buffer.from(codeHash(email, code), 'hex');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  const token = randomBytes(32).toString('hex');
  // Exchange the code exactly once; only one concurrent verification can win.
  const result = await User.updateOne({
    _id: user._id, resetPasswordCodeHash: user.resetPasswordCodeHash,
    resetPasswordExpires: { $gt: new Date() },
  }, {
    $set: { resetPasswordTokenHash: resetTokenHash(token), resetPasswordTokenExpires: new Date(Date.now() + RESET_MS) },
    $unset: { resetPasswordCode: 1, resetPasswordCodeHash: 1, resetPasswordExpires: 1, resetPasswordAttempts: 1 },
  });
  return result.modifiedCount === 1 ? token : null;
}

export async function completePasswordReset(token, newPassword) {
  await dbConnect();
  const password = await bcrypt.hash(newPassword, 10);
  // Password change, token consumption, and old-session invalidation are one write.
  const user = await User.findOneAndUpdate({
    resetPasswordTokenHash: resetTokenHash(token), resetPasswordTokenExpires: { $gt: new Date() },
  }, { $set: { password }, $inc: { authVersion: 1 }, $unset: resetFields }, { new: true }).select('_id');
  return !!user;
}
