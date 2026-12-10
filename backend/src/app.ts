import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Connection } from 'mongoose';
import type { AppConfig } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createAuthRateLimiter } from './middleware/rateLimit';
import { createAuthController } from './modules/auth/auth.controller';
import { createAuthRouter } from './modules/auth/auth.routes';
import { AuthService } from './modules/auth/auth.service';
import { JwtTokenService, type TokenService } from './modules/auth/token';
import { MongoUserRepository, type UserRepository } from './modules/auth/user.repository';
import { systemClock, type Clock } from './shared/clock';

export interface AppServices {
  config: AppConfig;
  clock: Clock;
  connection: Connection;
  userRepository: UserRepository;
  tokens: TokenService;
  authService: AuthService;
}

export interface CreateServicesInput {
  config: AppConfig;
  connection: Connection;
  clock?: Clock;
  overrides?: Partial<Pick<AppServices, 'userRepository' | 'tokens' | 'authService'>>;
}

/** Builds every service explicitly, so tests can inject fakes and a fake clock. */
export function createServices(input: CreateServicesInput): AppServices {
  const clock = input.clock ?? systemClock;
  const userRepository = input.overrides?.userRepository ?? new MongoUserRepository();
  const tokens =
    input.overrides?.tokens ??
    new JwtTokenService(input.config.jwtSecret, input.config.jwtExpiresIn);
  const authService =
    input.overrides?.authService ?? new AuthService(userRepository, tokens);

  return {
    config: input.config,
    clock,
    connection: input.connection,
    userRepository,
    tokens,
    authService,
  };
}

export function createApp(services: AppServices): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || services.config.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed'));
      },
    }),
  );
  app.use(express.json({ limit: '16kb' }));

  const authController = createAuthController(services.authService);
  app.use(
    '/api/auth',
    createAuthRouter({
      controller: authController,
      rateLimiter: createAuthRateLimiter(services.config.authRateLimitMax),
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
