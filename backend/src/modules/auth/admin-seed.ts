import { hashPassword } from './password';
import type { UserRecord, UserRepository } from './user.repository';

export interface SeedAdminInput {
  name: string;
  email: string;
  password: string;
}

/** bcrypt only uses the first 72 bytes, so the seed checks bytes, not characters. */
export const MAX_PASSWORD_BYTES = 72;

/**
 * Admins are never created through the public API, so registration cannot
 * escalate a role. The seed is idempotent: running it again updates the account.
 */
export async function seedAdmin(
  users: UserRepository,
  input: SeedAdminInput,
): Promise<UserRecord> {
  if (Buffer.byteLength(input.password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new Error(`ADMIN_PASSWORD must be at most ${MAX_PASSWORD_BYTES} bytes`);
  }

  const email = input.email.trim().toLowerCase();
  const passwordHash = await hashPassword(input.password);
  const existing = await users.findByEmail(email);

  if (existing) {
    return users.updateById(existing.id, { name: input.name, passwordHash, role: 'admin' });
  }

  return users.create({ name: input.name, email, passwordHash, role: 'admin' });
}
