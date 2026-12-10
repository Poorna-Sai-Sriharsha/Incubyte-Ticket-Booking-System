import { AppError, conflict } from '../../shared/errors';
import { hashPassword, verifyPassword } from './password';
import type { LoginInput, RegisterInput } from './auth.schema';
import type { TokenService } from './token';
import type { UserRecord, UserRepository } from './user.repository';

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

const emailTaken = (): AppError =>
  conflict('EMAIL_TAKEN', 'An account with this email already exists');

const isDuplicateKey = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error as { code?: number }).code === 11000;

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly tokens: TokenService,
  ) {}

  async register(input: RegisterInput): Promise<UserRecord> {
    const email = normalizeEmail(input.email);

    if (await this.users.findByEmail(email)) throw emailTaken();

    const passwordHash = await hashPassword(input.password);

    try {
      return await this.users.create({
        name: input.name.trim(),
        email,
        passwordHash,
        role: 'user',
      });
    } catch (error) {
      // The unique index is the real guard when two requests race.
      if (isDuplicateKey(error)) throw emailTaken();
      throw error;
    }
  }

  async login(input: LoginInput): Promise<{ token: string; user: UserRecord }> {
    const user = await this.users.findByEmail(normalizeEmail(input.email));
    const passwordMatches = user ? await verifyPassword(input.password, user.passwordHash) : false;

    // Same error and message for an unknown email and a wrong password.
    if (!user || !passwordMatches) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
    }

    return { token: this.tokens.sign(user), user };
  }
}
