import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root .env if present
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config();

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  JWT_SECRET: z.string().min(16),
  COOKIE_SECRET: z.string().min(16),
  ONBOARDING_TOKEN_PEPPER: z.string().min(8),
  RAZORPAY_WEBHOOK_SECRET: z.string().default('whsec_alcovia_demo_secret'),
  APP_BASE_URL: z.string().default('http://localhost:3000'),
  APK_DOWNLOAD_URL: z.string().default('https://cdn.alcovia.example.com/app/alcovia-student-v1.0.0.apk'),
});

export const env = EnvSchema.parse(process.env);
