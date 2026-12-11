import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../shared/errors';

interface ErrorBody {
  error: { code: string; message: string; details: unknown[] };
}

const send = (res: Response, status: number, body: ErrorBody): void => {
  res.status(status).json(body);
};

const isBodyParseError = (error: unknown): boolean =>
  error instanceof SyntaxError && 'body' in error;

const isPayloadTooLarge = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { type?: string; status?: number };
  return candidate.type === 'entity.too.large' || candidate.status === 413;
};

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error as { code?: number }).code === 11000;

export function notFoundHandler(_req: Request, res: Response): void {
  send(res, 404, {
    error: { code: 'ROUTE_NOT_FOUND', message: 'Route not found', details: [] },
  });
}

/** Converts every thrown value into the shared error shape. No stack trace leaves the server. */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof AppError) {
    send(res, error.status, {
      error: { code: error.code, message: error.message, details: error.details },
    });
    return;
  }

  if (isBodyParseError(error)) {
    send(res, 400, {
      error: { code: 'INVALID_JSON', message: 'The request body is not valid JSON', details: [] },
    });
    return;
  }

  if (isPayloadTooLarge(error)) {
    send(res, 413, {
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large', details: [] },
    });
    return;
  }

  if (isDuplicateKeyError(error)) {
    send(res, 409, {
      error: { code: 'DUPLICATE_KEY', message: 'That value already exists', details: [] },
    });
    return;
  }

  // Unexpected failures are logged with the stack on the server only.
  console.error('Unhandled error:', error);
  send(res, 500, {
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong', details: [] },
  });
}
