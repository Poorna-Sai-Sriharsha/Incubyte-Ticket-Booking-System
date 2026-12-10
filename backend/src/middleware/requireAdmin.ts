import type { NextFunction, Request, Response } from 'express';
import { forbidden } from '../shared/errors';
import { getCurrentUser } from './authenticate';

/** Authorisation lives on the server. Hiding a button is not security. */
export function requireAdmin(_req: Request, res: Response, next: NextFunction): void {
  if (getCurrentUser(res).role !== 'admin') {
    next(forbidden('This action requires an administrator'));
    return;
  }
  next();
}
