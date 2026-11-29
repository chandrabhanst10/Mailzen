import { z } from 'zod';

const base64Bytes = (expected: number) =>
  z.string().refine((v) => Buffer.from(v, 'base64').length === expected, {
    error: `must be exactly ${expected} bytes, base64-encoded`,
  });

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v === undefined || v.trim() === '' ? undefined : v));

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, 'must be a mongodb:// or mongodb+srv:// URI'),
  JWT_ACCESS_SECRET: z.string().min(64, 'must be at least 64 characters'),
  ENCRYPTION_KEY: base64Bytes(32),
  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),
  APPS_SCRIPT_URL: optionalString,
  APPS_SCRIPT_SECRET: optionalString,
  SENTRY_DSN: optionalString,
  // The logger reads it at startup (before this parse), so it is only documented and checked here.
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  SEED_USER_EMAIL: optionalString,
  SEED_USER_PASSWORD: optionalString,
  LIVE_TEST_RECIPIENT: optionalString,
  SENDER_NAME: z.string().min(1).default('Chandrabhan Singh Thakur'),
  // Lets new people create an account from the app. Set to "false" to close sign-up.
  ALLOW_REGISTRATION: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  TZ_DISPLAY: z.string().min(1).default('Asia/Kolkata'),
  DAILY_SEND_LIMIT: z.coerce.number().int().positive().default(100),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${problems}`);
  }
  return result.data;
}

let cached: Env | undefined;

export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
