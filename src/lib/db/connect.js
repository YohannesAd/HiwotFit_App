import mongoose from 'mongoose';

// Shared by hot reloads and warm Vercel invocations, including in-flight connects.
const cached = global.mongoose || (global.mongoose = { conn: null, promise: null });

function unavailable(message, cause) {
  const error = new Error(message, { cause });
  error.code = 'DB_UNAVAILABLE';
  return error;
}

export default async function dbConnect() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw unavailable('Please define the MONGODB_URI environment variable in .env.local');
  // The MongoDB driver reconnects an established client after topology changes.
  // readyState=0 alone must not create a second pool during a transient outage.
  if (cached.conn) return cached.conn;
  if (!cached.promise) {
    cached.promise = mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false }).then(connection => {
      cached.conn = connection;
      return connection;
    }).catch(error => {
      cached.conn = null;
      cached.promise = null;
      const dnsFailure = /querySrv|ENOTFOUND|ENODATA/.test(error.message);
      throw unavailable(dnsFailure
        ? 'MongoDB DNS lookup failed. Check that the Atlas cluster is active and MONGODB_URI matches its current connection string.'
        : 'Failed to establish MongoDB connection. Check database availability, credentials, and network access.', error);
    });
  }
  return cached.promise;
}
