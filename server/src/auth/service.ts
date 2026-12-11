import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { LIMITS } from '@sanmar/shared';
import type { AppConfig } from '../config.js';
import type { Clock } from '../clock.js';
import { apiErrors } from '../errors.js';
import { newId, randomToken, sha256 } from '../ids.js';
import type { RefreshTokenRecord, Store, UserRecord } from '../store/types.js';

const BCRYPT_ROUNDS = 10;

export type AccessToken = {
  accessToken: string;
  expiresAt: string;
  userId: string;
};

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function createAccessToken(config: AppConfig, clock: Clock, userId: string): AccessToken {
  const accessToken = jwt.sign({ sub: userId, typ: 'access' }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.accessTokenTtlSec,
  });
  return {
    accessToken,
    expiresAt: new Date(clock.now().getTime() + config.accessTokenTtlSec * 1000).toISOString(),
    userId,
  };
}

export function verifyAccessToken(config: AppConfig, token: string): string | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || payload === null) return null;
    if (payload.typ !== 'access' || typeof payload.sub !== 'string') return null;
    return payload.sub;
  } catch {
    return null;
  }
}

export async function issueRefreshToken(
  store: Store,
  config: AppConfig,
  clock: Clock,
  userId: string,
): Promise<string> {
  const now = clock.now();
  const raw = randomToken();
  const record: RefreshTokenRecord = {
    id: newId('rt'),
    userId,
    tokenHash: sha256(raw),
    expiresAt: new Date(now.getTime() + config.refreshTokenTtlSec * 1000),
    revokedAt: null,
    createdAt: now,
  };
  await store.createRefreshToken(record);
  await store.pruneRefreshTokens(userId, LIMITS.maxRefreshTokensPerUser, now);
  return raw;
}

export type RotatedRefresh = {
  userId: string;
  refreshToken: string;
};

/**
 * Rotating refresh: the old token is revoked before a new one is issued. Reuse
 * of an already-revoked token revokes every refresh token for that user.
 */
export async function rotateRefreshToken(
  store: Store,
  config: AppConfig,
  clock: Clock,
  rawToken: string,
): Promise<RotatedRefresh> {
  const now = clock.now();
  const record = await store.findRefreshTokenByHash(sha256(rawToken));
  if (!record) throw apiErrors.unauthenticated('Invalid refresh token');
  if (record.revokedAt !== null) {
    await store.revokeRefreshTokensForUser(record.userId, now);
    throw apiErrors.unauthenticated('Refresh token has already been used');
  }
  if (record.expiresAt.getTime() <= now.getTime()) {
    await store.revokeRefreshToken(record.id, now);
    throw apiErrors.unauthenticated('Refresh token has expired');
  }
  const user = await store.findUserById(record.userId);
  if (!user) throw apiErrors.unauthenticated('Invalid refresh token');

  await store.revokeRefreshToken(record.id, now);
  const refreshToken = await issueRefreshToken(store, config, clock, user.id);
  return { userId: user.id, refreshToken };
}

export async function registerUser(
  store: Store,
  input: { username: string; email: string; password: string },
): Promise<UserRecord> {
  const passwordHash = await hashPassword(input.password);
  return store.createUser({
    id: newId('usr'),
    username: input.username,
    email: input.email,
    passwordHash,
    avatarUrl: null,
    verifiedPersonalBestM: null,
  });
}

export async function loginUser(
  store: Store,
  input: { email: string; password: string },
): Promise<UserRecord> {
  const user = await store.findUserByEmail(input.email);
  if (!user) {
    // Constant-ish work to avoid leaking whether the email exists.
    await bcrypt.compare(input.password, '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
    throw apiErrors.unauthenticated('Invalid email or password');
  }
  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) throw apiErrors.unauthenticated('Invalid email or password');
  return user;
}
