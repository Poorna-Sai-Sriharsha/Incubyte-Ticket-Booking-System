import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Role } from './user.repository';

export interface TokenPayload {
  sub: string;
  role: Role;
}

export interface TokenService {
  sign(user: { id: string; role: Role }): string;
  verify(token: string): TokenPayload;
}

export class JwtTokenService implements TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string,
  ) {}

  sign(user: { id: string; role: Role }): string {
    return jwt.sign({ role: user.role }, this.secret, {
      subject: user.id,
      algorithm: 'HS256',
      expiresIn: this.expiresIn as SignOptions['expiresIn'],
    });
  }

  /** The algorithm is pinned so a token cannot choose a weaker verification. */
  verify(token: string): TokenPayload {
    const payload = jwt.verify(token, this.secret, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || typeof payload.sub !== 'string') {
      throw new Error('Token payload is missing a subject');
    }
    const role = payload.role === 'admin' ? 'admin' : 'user';
    return { sub: payload.sub, role };
  }
}
