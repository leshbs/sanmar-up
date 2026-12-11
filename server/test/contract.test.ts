import assert from 'node:assert/strict';
import test from 'node:test';
import { API_VERSION } from '@sanmar/shared';
import {
  auth,
  createAccount,
  createTestContext,
  extractRefreshCookie,
  json,
} from './helpers.js';

test('health endpoint and envelope metadata are contract-compliant', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());

  const health = await app.inject({ method: 'GET', url: '/api/health' });
  assert.equal(health.statusCode, 200);
  const body = json<{ data: { status: string }; meta: { requestId: string; apiVersion: number } }>(
    health,
  );
  assert.equal(body.data.status, 'ok');
  assert.equal(body.meta.apiVersion, API_VERSION);
  assert.ok(body.meta.requestId);
  assert.equal(health.headers['x-request-id'], body.meta.requestId);
  assert.equal(health.headers['x-api-version'], String(API_VERSION));
});

test('unknown routes return a structured 404 envelope', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/api/does-not-exist' });
  assert.equal(response.statusCode, 404);
  const body = json<{ error: { code: string; message: string }; meta: { requestId: string } }>(
    response,
  );
  assert.equal(body.error.code, 'NOT_FOUND');
  assert.ok(body.meta.requestId);
  assert.ok(response.headers['x-request-id']);
});

test('validation errors are 400 with safe details', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());

  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { username: 'x', email: 'not-an-email', password: 'short' },
  });
  assert.equal(response.statusCode, 400);
  const body = json<{
    error: { code: string; details: Array<{ path: string; message: string }> };
  }>(response);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.ok(Array.isArray(body.error.details));
  assert.ok(body.error.details.length >= 3);
  assert.ok(!JSON.stringify(body).includes('passwordHash'));
});

test('unknown request fields are rejected', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());

  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: {
      username: 'strict_user',
      email: 'strict@example.com',
      password: 'password123',
      isAdmin: true,
    },
  });
  assert.equal(response.statusCode, 400);
});

test('login sets an HttpOnly refresh cookie and never returns a password hash', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());

  await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { username: 'cookie_user', email: 'cookie@example.com', password: 'password123' },
  });
  const login = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: 'cookie@example.com', password: 'password123' },
  });
  assert.equal(login.statusCode, 200);
  const raw = login.headers['set-cookie'];
  const cookieHeader = Array.isArray(raw) ? raw.join(';') : raw ?? '';
  assert.match(cookieHeader, /HttpOnly/i);
  assert.ok(extractRefreshCookie(login));
  assert.ok(!login.body.includes('passwordHash'));
  assert.ok(!login.body.includes('password123'));
});

test('oversized Idempotency-Key is rejected', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'contract_idem');

  const response = await app.inject({
    method: 'POST',
    url: '/api/game/sessions',
    headers: { ...auth(account.token), 'idempotency-key': 'x'.repeat(300) },
    payload: { rulesetId: 'standard' },
  });
  assert.equal(response.statusCode, 400);
});
