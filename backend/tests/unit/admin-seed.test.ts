import { describe, expect, it } from 'vitest';
import { seedAdmin } from '../../src/modules/auth/admin-seed';
import { verifyPassword } from '../../src/modules/auth/password';
import type { CreateUserInput, UserRecord, UserRepository } from '../../src/modules/auth/user.repository';

class FakeUserRepository implements UserRepository {
  readonly users = new Map<string, UserRecord>();

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.users.get(email) ?? null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    return [...this.users.values()].find((user) => user.id === id) ?? null;
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    const user: UserRecord = { id: `id-${this.users.size + 1}`, ...input };
    this.users.set(user.email, user);
    return user;
  }

  async updateById(
    id: string,
    changes: Partial<Pick<UserRecord, 'name' | 'passwordHash' | 'role'>>,
  ): Promise<UserRecord> {
    const user = await this.findById(id);
    if (!user) throw new Error('not found');
    const updated = { ...user, ...changes };
    this.users.set(updated.email, updated);
    return updated;
  }
}

describe('seedAdmin', () => {
  it('creates an admin with a lowercase email and a hashed password', async () => {
    const users = new FakeUserRepository();

    const admin = await seedAdmin(users, {
      name: 'Box Office Admin',
      email: '  Admin@Example.com ',
      password: 'admin-password-1',
    });

    expect(admin.role).toBe('admin');
    expect(admin.email).toBe('admin@example.com');
    expect(admin.passwordHash).not.toBe('admin-password-1');
    expect(await verifyPassword('admin-password-1', admin.passwordHash)).toBe(true);
  });

  it('rejects a password longer than 72 bytes', async () => {
    const users = new FakeUserRepository();

    await expect(
      seedAdmin(users, {
        name: 'Box Office Admin',
        email: 'admin@example.com',
        password: 'x'.repeat(73),
      }),
    ).rejects.toThrow(/72 bytes/);
    expect(users.users.size).toBe(0);
  });

  it('updates the same account when it runs again', async () => {
    const users = new FakeUserRepository();
    const input = {
      name: 'Box Office Admin',
      email: 'admin@example.com',
      password: 'admin-password-1',
    };

    await seedAdmin(users, input);
    const second = await seedAdmin(users, { ...input, password: 'a-new-password-2' });

    expect(users.users.size).toBe(1);
    expect(second.role).toBe('admin');
    expect(await verifyPassword('a-new-password-2', second.passwordHash)).toBe(true);
  });
});
