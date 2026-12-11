import { z } from 'zod';

/** Strict: unknown fields fail, so a client cannot smuggle in a role. */
/** bcrypt only uses the first 72 bytes, so every password must fit in 72 bytes. */
const MAX_PASSWORD_BYTES = 72;

const fitsInBcrypt = (value: string): boolean =>
  Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES;

const passwordBytesMessage = 'Password must be at most 72 bytes';

export const registerSchema = z.strictObject({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.email('Enter a valid email address').max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .refine(fitsInBcrypt, passwordBytesMessage),
});

// The same byte limit on login, so a longer password cannot match its 72-byte prefix.
export const loginSchema = z.strictObject({
  email: z.email('Enter a valid email address').max(254),
  password: z.string().min(1, 'Password is required').refine(fitsInBcrypt, passwordBytesMessage),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
