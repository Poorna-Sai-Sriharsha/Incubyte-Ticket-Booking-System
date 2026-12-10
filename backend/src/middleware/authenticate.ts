import type { NextFunction, Request, Response } from 'express';
import { unauthenticated } from '../shared/errors';
import type { TokenService } from '../modules/auth/token';
import type { Role, UserRepository } from '../modules/auth/user.repository';

export interface CurrentUser {
  id: string;
  role: Role;
}

export const getCurrentUser = (res: Response): CurrentUser => res.locals.user as CurrentUser;

/**
 * Verifies the bearer token and loads the account, so a deleted user or a
 * changed role is respected immediately and the signature is pinned to HS256.
 */
export function authenticate(users: UserRepository, tokens: TokenService) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const header = req.header('authorization');
    if (!header?.startsWith('Bearer ')) {
      next(unauthenticated());
      return;
    }

    try {
      const payload = tokens.verify(header.slice('Bearer '.length).trim());
      const user = await users.findById(payload.sub);
      if (!user) {
        next(unauthenticated('Invalid or expired token'));
        return;
      }
      res.locals.user = { id: user.id, role: user.role } satisfies CurrentUser;
      next();
    } catch {
      next(unauthenticated('Invalid or expired token'));
    }
  };
}
