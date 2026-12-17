import mongoose from 'mongoose';
import { logger } from '../logger/index.js';

const STATE_LABELS: Record<number, string> = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };

export function dbState(): string {
  return STATE_LABELS[mongoose.connection.readyState] ?? 'unknown';
}

export function dbReady(): boolean {
  return mongoose.connection.readyState === 1;
}

export function dbName(): string | null {
  return mongoose.connection.name || null;
}

/**
 * Connect to the URL-based MongoDB (Atlas / remote); the caller decides whether a failure is fatal.
 *
 * A connection string whose path omits the database leaves mongoose on `test`, which is rarely
 * what production wants — `MONGODB_DB_NAME` says which one to use.
 */
export async function connectDb(uri: string, name?: string): Promise<void> {
  await mongoose.connect(uri, name ? { dbName: name } : {});
  logger.info({ host: mongoose.connection.host, db: mongoose.connection.name }, 'MongoDB connected');
}

/** How many documents a collection holds, for the health endpoint; -1 when it cannot be read. */
export async function countDocuments(collection: string): Promise<number | null> {
  if (!dbReady() || !mongoose.connection.db) return null;
  try {
    return await mongoose.connection.db.collection(collection).countDocuments();
  } catch {
    return -1;
  }
}

export async function disconnectDb(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected');
  }
}
