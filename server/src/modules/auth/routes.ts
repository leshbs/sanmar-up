import type { FastifyInstance } from 'fastify';
import { REFRESH_COOKIE_NAME, type AuthTokensDto } from '@sanmar/shared';
import { loginSchema, registerSchema } from '@sanmar/shared';
import { clearRefreshCookie, setRefreshCookie } from '../../auth/cookies.js';
import {
  createAccessToken,
  issueRefreshToken,
  loginUser,
  registerUser,
  rotateRefreshToken,
} from '../../auth/service.js';
import { apiErrors } from '../../errors.js';
import { parse, send } from '../../http.js';
import { sha256 } from '../../ids.js';

const authRateLimit = { rateLimit: { max: 10, timeWindow: '1 minute' } };

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/auth/register', { config: authRateLimit }, async (request, reply) => {
    const body = parse(registerSchema, request.body);
    const user = await registerUser(app.store, body);
    return send(reply, { userId: user.id }, 201);
  });

  app.post('/api/auth/login', { config: authRateLimit }, async (request, reply) => {
    const body = parse(loginSchema, request.body);
    const user = await loginUser(app.store, body);
    const tokens: AuthTokensDto = createAccessToken(app.config, app.clock, user.id);
    const refreshToken = await issueRefreshToken(app.store, app.config, app.clock, user.id);
    setRefreshCookie(reply, app.config, refreshToken);
    return send(reply, tokens);
  });

  app.post('/api/auth/refresh', { config: authRateLimit }, async (request, reply) => {
    const raw = request.cookies[REFRESH_COOKIE_NAME];
    if (!raw) throw apiErrors.unauthenticated('Missing refresh token');
    const rotated = await rotateRefreshToken(app.store, app.config, app.clock, raw);
    setRefreshCookie(reply, app.config, rotated.refreshToken);
    return send(reply, createAccessToken(app.config, app.clock, rotated.userId));
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const raw = request.cookies[REFRESH_COOKIE_NAME];
    if (raw) {
      const record = await app.store.findRefreshTokenByHash(sha256(raw));
      if (record) await app.store.revokeRefreshToken(record.id, app.clock.now());
    }
    clearRefreshCookie(reply);
    return send(reply, { loggedOut: true });
  });
}
