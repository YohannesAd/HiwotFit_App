import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: String, // SHA-256 of the JWT; never store the credential itself.
  expiresAt: { type: Date, required: true, expires: 0 },
});

export default mongoose.models.RevokedSession || mongoose.model('RevokedSession', schema);
