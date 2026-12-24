import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
  count: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  expiresAt: { type: Date, required: true, expires: 0 },
});

export default mongoose.models.AuthRateLimit || mongoose.model('AuthRateLimit', schema);
