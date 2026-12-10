import { rateLimit } from 'express-rate-limit';

/** Limits brute force attempts on the public auth routes. */
export function createAuthRateLimiter(max: number) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many authentication attempts. Try again later.',
          details: [],
        },
      });
    },
  });
}
