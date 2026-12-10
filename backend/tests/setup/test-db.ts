import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

/**
 * Tests run against a real MongoDB engine started in memory as a replica set,
 * so transactions behave the same way they do in local Docker.
 * The running app never uses this database.
 */
let replSet: MongoMemoryReplSet | null = null;
let connecting: Promise<void> | null = null;

async function start(): Promise<void> {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(replSet.getUri('event_tickets_test'), {
    serverSelectionTimeoutMS: 10_000,
  });
}

export async function connectTestDb(): Promise<void> {
  connecting ??= start();
  await connecting;
  // Unique indexes must exist before tests rely on them.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export async function clearDatabase(): Promise<void> {
  const db = mongoose.connection.db;
  if (!db) return;
  const collections = await db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

export async function disconnectTestDb(): Promise<void> {
  await mongoose.disconnect();
  await replSet?.stop();
  replSet = null;
  connecting = null;
}
