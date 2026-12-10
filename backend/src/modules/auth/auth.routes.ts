import { Router } from 'express';
import { validate } from '../../middleware/validate';
import type { AuthController } from './auth.controller';
import { loginSchema, registerSchema } from './auth.schema';

export function createAuthRouter(deps: {
  controller: AuthController;
  rateLimiter: ReturnType<typeof import('../../middleware/rateLimit').createAuthRateLimiter>;
}): Router {
  const router = Router();
  const { controller, rateLimiter } = deps;

  router.post('/register', rateLimiter, validate({ body: registerSchema }), controller.register);
  router.post('/login', rateLimiter, validate({ body: loginSchema }), controller.login);

  return router;
}
