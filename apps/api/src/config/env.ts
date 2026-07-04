import { z } from 'zod';

export const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  // Empty by default: dev-login works without Google; /auth/google returns 503 until set.
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GOOGLE_REDIRECT_URI: z
    .url()
    .default('http://localhost:5173/api/auth/google/callback'),
  WEB_ORIGIN: z.url().default('http://localhost:5173'),
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
});

export type Env = z.infer<typeof envSchema>;

/** Fails the bootstrap loudly on invalid/missing env (12-factor, no silent fallbacks). */
export function validateEnv(config: Record<string, unknown>): Env {
  return envSchema.parse(config);
}
