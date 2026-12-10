import { describe, expect, it } from 'vitest';
import { AuthService } from '../../src/modules/auth/auth.service';
import type { UserRecord, UserRepository } from '../../src/modules/auth/user.repository';
import type { TokenService } from '../../src/modules/auth/token';

const user: UserRecord = {
  id: '64b7f0f0f0f0f0f0f0f0f0f0',
  name: 'Asha Rao',
  email: 'asha@example.com',
  passwordHash: '$2b$12$invalid.hash.used.only.for.the.unknown.email.test',
  role: 'user',
};

const tokens: TokenService = {
  sign: () => 'signed-token',
  verify: () => ({ sub: user.id, role: 'user' }),
};

const users = (overrides: Partial<UserRepository>): UserRepository =>
  overrides as UserRepository;

describe('AuthService.login', () => {
  it('gives the same error for an unknown email', async () => {
    const service = new AuthService(users({ findByEmail: async () => null }), tokens);

    await expect(
      service.login({ email: 'nobody@example.com', password: 'whatever-1' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('gives the same error for a wrong password', async () => {
    const service = new AuthService(users({ findByEmail: async () => user }), tokens);

    await expect(
      service.login({ email: 'asha@example.com', password: 'not-the-password' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });
});

describe('AuthService.register', () => {
  it('refuses an email that is already registered before hashing', async () => {
    const service = new AuthService(users({ findByEmail: async () => user }), tokens);

    await expect(
      service.register({ name: 'Asha', email: 'ASHA@example.com', password: 'another-pass' }),
    ).rejects.toMatchObject({ code: 'EMAIL_TAKEN' });
  });

  it('maps a unique index error to EMAIL_TAKEN', async () => {
    const service = new AuthService(
      users({
        findByEmail: async () => null,
        create: async () => {
          throw Object.assign(new Error('duplicate'), { code: 11000 });
        },
      }),
      tokens,
    );

    await expect(
      service.register({ name: 'Asha', email: 'asha@example.com', password: 'another-pass' }),
    ).rejects.toMatchObject({ code: 'EMAIL_TAKEN' });
  });
});
