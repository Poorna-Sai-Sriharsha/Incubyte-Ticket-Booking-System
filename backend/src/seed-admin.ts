import 'dotenv/config';
import mongoose from 'mongoose';
import { loadConfig } from './config/env';
import { MAX_PASSWORD_BYTES, seedAdmin } from './modules/auth/admin-seed';
import { MongoUserRepository } from './modules/auth/user.repository';

const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
const name = process.env.ADMIN_NAME ?? 'Box Office Admin';

async function main(): Promise<void> {
  if (!email || !password) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD before running the seed');
  }
  if (password.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters');
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new Error(`ADMIN_PASSWORD must be at most ${MAX_PASSWORD_BYTES} bytes`);
  }

  const config = loadConfig();
  await mongoose.connect(config.mongodbUri);

  const admin = await seedAdmin(new MongoUserRepository(), { name, email, password });
  console.log(`Admin ready: ${admin.email} (${admin.role})`);

  await mongoose.disconnect();
}

main().catch((error: unknown) => {
  console.error('Admin seed failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
