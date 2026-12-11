import assert from 'node:assert/strict';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import {
  REFRESH_COOKIE_NAME,
  type ActionInput,
  type ActionsDto,
  type ApiSuccess,
  type AuthTokensDto,
  type ScoreDto,
  type SessionDto,
} from '@sanmar/shared';
import { buildApp } from '../src/app.js';
import { FakeClock } from '../src/clock.js';
import { loadConfig, type AppConfig } from '../src/config.js';
import { MemoryEventTransport } from '../src/events/transport.js';
import { QUIZ_BANK } from '../src/modules/quiz/bank.js';
import { MemoryCompetitiveStore } from '../src/store/memory-competitive.js';
import { MemoryStore } from '../src/store/memory.js';

export const TEST_START = new Date('2026-01-01T12:00:00.000Z');

export type TestContext = {
  app: FastifyInstance;
  store: MemoryStore;
  competitiveStore: MemoryCompetitiveStore;
  events: MemoryEventTransport;
  clock: FakeClock;
  config: AppConfig;
};

export async function createTestContext(clock = new FakeClock(TEST_START)): Promise<TestContext> {
  const config = loadConfig({
    NODE_ENV: 'test',
    STORE: 'memory',
    JWT_SECRET: 'test-secret',
    ACCESS_TOKEN_TTL_SEC: '900',
    REFRESH_TOKEN_TTL_SEC: '2592000',
    RATE_LIMIT_MAX: '100000',
    CORS_ORIGIN: 'http://localhost:5173',
    IDEMPOTENCY_TTL_SEC: '86400',
  });
  const store = new MemoryStore();
  const competitiveStore = new MemoryCompetitiveStore(QUIZ_BANK);
  const events = new MemoryEventTransport();
  const app = await buildApp({ config, store, clock, competitiveStore, events });
  await app.ready();
  return { app, store, competitiveStore, events, clock, config };
}

export function extractRefreshCookie(response: LightMyRequestResponse): string {
  const raw = response.headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const cookie = list.find((value) => value.startsWith(`${REFRESH_COOKIE_NAME}=`));
  assert.ok(cookie, 'expected a refresh cookie to be set');
  return cookie.split(';')[0]!;
}

export type TestAccount = {
  userId: string;
  username: string;
  email: string;
  password: string;
  token: string;
  refreshCookie: string;
};

export async function createAccount(
  app: FastifyInstance,
  suffix: string,
): Promise<TestAccount> {
  const username = `user_${suffix}`;
  const email = `${suffix}@example.com`;
  const password = 'password123';

  const register = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { username, email, password },
  });
  assert.equal(register.statusCode, 201, register.body);

  const login = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email, password },
  });
  assert.equal(login.statusCode, 200, login.body);

  const tokens = login.json() as ApiSuccess<AuthTokensDto>;
  return {
    userId: tokens.data.userId,
    username,
    email,
    password,
    token: tokens.data.accessToken,
    refreshCookie: extractRefreshCookie(login),
  };
}

export function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

export function json<T>(response: LightMyRequestResponse): T {
  return response.json() as T;
}

export async function startSession(
  app: FastifyInstance,
  token: string,
  rulesetId = 'standard',
): Promise<SessionDto> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/game/sessions',
    headers: auth(token),
    payload: { rulesetId },
  });
  assert.equal(response.statusCode, 201, response.body);
  return json<ApiSuccess<SessionDto>>(response).data;
}

export function makeActions(count: number, startSeq = 1): ActionInput[] {
  return Array.from({ length: count }, (_, index) => {
    const seq = startSeq + index;
    return { seq, tick: seq * 10, kind: 'move', payload: { xWorldPx: seq } };
  });
}

export async function sendActions(
  app: FastifyInstance,
  token: string,
  sessionId: string,
  actions: ActionInput[],
): Promise<ActionsDto> {
  const response = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${sessionId}/actions`,
    headers: auth(token),
    payload: { actions },
  });
  assert.equal(response.statusCode, 200, response.body);
  return json<ApiSuccess<ActionsDto>>(response).data;
}

export async function submitScore(
  app: FastifyInstance,
  token: string,
  sessionId: string,
  heightM: number,
  lastActionSeq: number,
): Promise<ScoreDto> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/scores',
    headers: auth(token),
    payload: { sessionId, heightM, achievedAtTick: lastActionSeq * 10, lastActionSeq },
  });
  assert.equal(response.statusCode, 201, response.body);
  return json<ApiSuccess<ScoreDto>>(response).data;
}
