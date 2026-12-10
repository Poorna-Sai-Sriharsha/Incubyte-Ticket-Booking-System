import { z } from 'zod';

/** The app refuses to start when required settings are missing or unsafe. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  mongodbUri: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  corsOrigins: string[];
  authRateLimitMax: number;
}

const wholeNumber = (label: string) => z.string().regex(/^\d+$/, `${label} must be a whole number`);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: wholeNumber('PORT').default('4000'),
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\/.+/, 'MONGODB_URI must be a mongodb:// connection string'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().min(1).default('1h'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  AUTH_RATE_LIMIT_MAX: wholeNumber('AUTH_RATE_LIMIT_MAX').default('20'),
});

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);

  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new ConfigError(`Invalid environment configuration:\n- ${problems.join('\n- ')}`);
  }

  const values = parsed.data;

  return {
    nodeEnv: values.NODE_ENV,
    port: Number(values.PORT),
    mongodbUri: values.MONGODB_URI,
    jwtSecret: values.JWT_SECRET,
    jwtExpiresIn: values.JWT_EXPIRES_IN,
    corsOrigins: values.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
    authRateLimitMax: Number(values.AUTH_RATE_LIMIT_MAX),
  };
}
