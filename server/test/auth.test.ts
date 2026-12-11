import assert from 'node:assert/strict';
import test from 'node:test';
import type { ApiSuccess, AuthTokensDto, PlayerProfileDto } from '@sanmar/shared';
import {
  auth,
  createAccount,
  createTestContext,
  extractRefreshCookie,
  json,
} from './helpers.js';

test('register, login and profile happy path', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());

  const register = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { username: 'matthew', email: 'MATTHEW@example.com', password: 'password123' },
  });
  assert.equal(register.statusCode, 201);
  const registered = json<ApiSuccess<{ userId: string }>>(register);
  assert.match(registered.data.userId, /^usr_/);
  assert.equal(registered.meta.apiVersion, 1);
  assert.ok(register.headers['x-request-id']);

  const duplicate = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { username: 'matthew2', email: 'matthew@example.com', password: 'password123' },
  });
  assert.equal(duplicate.statusCode, 409);
  assert.equal(json<{ error: { code: string } }>(duplicate).error.code, 'CONFLICT');

  const wrong = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: 'matthew@example.com', password: 'wrong-password' },
  });
  assert.equal(wrong.statusCode, 401);

  const login = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: 'matthew@example.com', password: 'password123' },
  });
  assert.equal(login.statusCode, 200);
  const tokens = json<ApiSuccess<AuthTokensDto>>(login).data;
  assert.ok(tokens.accessToken);

  const profile = await app.inject({
    method: 'GET',
    url: '/api/player/profile',
    headers: auth(tokens.accessToken),
  });
  assert.equal(profile.statusCode, 200);
  const profileBody = json<ApiSuccess<PlayerProfileDto>>(profile);
  assert.equal(profileBody.data.username, 'matthew');
  assert.equal(profileBody.data.verifiedPersonalBestM, null);
});

test('refresh rotates the token and reusing the old token revokes the family', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'refresh');

  const refreshed = await app.inject({
    method: 'POST',
    url: '/api/auth/refresh',
    headers: { cookie: account.refreshCookie },
  });
  assert.equal(refreshed.statusCode, 200, refreshed.body);
  const newCookie = extractRefreshCookie(refreshed);
  assert.notEqual(newCookie, account.refreshCookie);
  const newToken = json<ApiSuccess<AuthTokensDto>>(refreshed).data.accessToken;
  assert.ok(newToken);

  // Reusing the rotated-out token must fail and revoke the new token too.
  const reuse = await app.inject({
    method: 'POST',
    url: '/api/auth/refresh',
    headers: { cookie: account.refreshCookie },
  });
  assert.equal(reuse.statusCode, 401);

  const afterReuse = await app.inject({
    method: 'POST',
    url: '/api/auth/refresh',
    headers: { cookie: newCookie },
  });
  assert.equal(afterReuse.statusCode, 401);
});

test('logout revokes the refresh token', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'logout');

  const logout = await app.inject({
    method: 'POST',
    url: '/api/auth/logout',
    headers: { cookie: account.refreshCookie },
  });
  assert.equal(logout.statusCode, 200);
  assert.equal(json<ApiSuccess<{ loggedOut: boolean }>>(logout).data.loggedOut, true);

  const refresh = await app.inject({
    method: 'POST',
    url: '/api/auth/refresh',
    headers: { cookie: account.refreshCookie },
  });
  assert.equal(refresh.statusCode, 401);
});

test('access token is required and malformed tokens are rejected', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());

  const missing = await app.inject({ method: 'GET', url: '/api/player/profile' });
  assert.equal(missing.statusCode, 401);

  const malformed = await app.inject({
    method: 'GET',
    url: '/api/player/profile',
    headers: { authorization: 'Bearer not-a-jwt' },
  });
  assert.equal(malformed.statusCode, 401);
});
