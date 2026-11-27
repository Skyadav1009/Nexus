import mongoose from 'mongoose';
import { env } from './env';

let mongoConnected = false;

export async function connectDB(): Promise<boolean> {
  if (!env.MONGO_URI) {
    mongoConnected = false;
    return false;
  }

  try {
    await mongoose.connect(env.MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    mongoConnected = true;
    console.log('Connected to MongoDB');
    return true;
  } catch (err) {
    console.warn('MongoDB connection unavailable, continuing with local data store:', (err as Error).message);
    mongoConnected = false;
    return false;
  }
}

export function isMongoConnected(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}
