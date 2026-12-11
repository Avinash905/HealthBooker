import mongoose from 'mongoose';
import { env } from './env';

let pending: Promise<typeof mongoose> | null = null;

/**
 * Opens the database once and reuses the connection, which matters on Vercel
 * where the same instance serves many requests.
 */
export function connectDb(uri = env.mongoUri): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);
  if (!pending) {
    if (!uri) return Promise.reject(new Error('MONGO_URI is not set'));
    pending = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 10 })
      .catch((error: unknown) => {
        pending = null;
        throw error;
      });
  }
  return pending;
}

export async function disconnectDb() {
  pending = null;
  await mongoose.disconnect();
}
