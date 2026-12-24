import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: { type: String, required: true, match: /^[a-f0-9]{64}$/ }, // SHA-256 only, never the JWT.
  expiresAt: { type: Date, required: true, expires: 0 },
});

export default mongoose.models.RevokedSession || mongoose.model('RevokedSession', schema);
