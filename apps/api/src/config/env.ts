import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env if present, then local apps/api/.env override if present
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_URL: z.string().default('http://localhost:3000'),
  DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().optional(),
  JWT_SECRET: z.string().optional(),
  JWT_EXPIRES_IN: z.string().default('7d'),
  SIMULATOR_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  SIMULATOR_MATCH_ID: z.string().default('demo'),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(500).default(3000),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).default(8000),
  CRICKETDATA_API_KEY: z.string().optional(),
  CRICKETDATA_BASE_URL: z.string().default('https://api.cricapi.com/v1'),
  CRICKETDATA_CACHE_TTL_MS: z.coerce.number().int().min(15_000).default(60_000),
  LIVE_SCORE_PROVIDER: z
    .enum(['auto', 'datasportsapi', 'cricketdata'])
    .default('auto'),
  DATASPORTSAPI_KEY: z.string().optional(),
  DATASPORTSAPI_BASE_URL: z.string().default('https://api.datasportsapi.com/v2'),
  DATASPORTSAPI_CACHE_TTL_MS: z.coerce.number().int().min(10_000).default(30_000),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
