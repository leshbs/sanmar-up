export type StoreKind = 'memory' | 'prisma';

export type AppConfig = {
  nodeEnv: string;
  host: string;
  port: number;
  logLevel: string;
  store: StoreKind;
  databaseUrl: string | null;
  redisUrl: string | null;
  jwtSecret: string;
  accessTokenTtlSec: number;
  refreshTokenTtlSec: number;
  corsOrigin: string[];
  cookieSecure: boolean;
  rateLimitMax: number;
  rateLimitWindow: string;
  idempotencyTtlSec: number;
};

function intFromEnv(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Environment variable ${name} must be a positive integer`);
  }
  return parsed;
}

function boolFromEnv(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return value === 'true' || value === '1';
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const store = (env.STORE ?? 'memory') as StoreKind;
  if (store !== 'memory' && store !== 'prisma') {
    throw new Error("STORE must be either 'memory' or 'prisma'");
  }
  const corsOrigin = (env.CORS_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    nodeEnv,
    host: env.HOST ?? '0.0.0.0',
    port: intFromEnv(env.PORT, 3000, 'PORT'),
    logLevel: env.LOG_LEVEL ?? 'info',
    store,
    databaseUrl: env.DATABASE_URL ?? null,
    redisUrl: env.REDIS_URL ?? null,
    jwtSecret: env.JWT_SECRET ?? 'change-me-dev-only-secret',
    accessTokenTtlSec: intFromEnv(env.ACCESS_TOKEN_TTL_SEC, 900, 'ACCESS_TOKEN_TTL_SEC'),
    refreshTokenTtlSec: intFromEnv(env.REFRESH_TOKEN_TTL_SEC, 2_592_000, 'REFRESH_TOKEN_TTL_SEC'),
    corsOrigin,
    cookieSecure: boolFromEnv(env.COOKIE_SECURE, nodeEnv === 'production'),
    rateLimitMax: intFromEnv(env.RATE_LIMIT_MAX, 120, 'RATE_LIMIT_MAX'),
    rateLimitWindow: env.RATE_LIMIT_WINDOW ?? '1 minute',
    idempotencyTtlSec: intFromEnv(env.IDEMPOTENCY_TTL_SEC, 86_400, 'IDEMPOTENCY_TTL_SEC'),
  };
}
