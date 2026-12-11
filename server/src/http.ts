import type { FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { API_VERSION, LIMITS, type ApiSuccess } from '@sanmar/shared';
import { apiErrors } from './errors.js';
import { sha256 } from './ids.js';
import type { Store } from './store/types.js';

export function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw apiErrors.validation(
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
  return result.data;
}

export function send<T>(reply: FastifyReply, data: T, statusCode = 200): FastifyReply {
  const body: ApiSuccess<T> = {
    data,
    meta: { requestId: reply.request.id, apiVersion: API_VERSION },
  };
  return reply.status(statusCode).send(body);
}

export type IdempotentResult = {
  statusCode: number;
  data: unknown;
};

// Serialize equal keys within a process, including requests from different app
// instances sharing a store. This does not reserve keys across processes.
const inFlight = new WeakMap<Store, Map<string, Promise<void>>>();

/**
 * Replays the stored response for a repeated (userId, method, route, key) with
 * the same body. A different body for the same key is rejected with 409.
 *
 * Concurrent requests with the same key are serialized within this process.
 * There is no atomic cross-process reservation or transaction with the action.
 */
export async function idempotent(
  request: FastifyRequest,
  store: Store,
  userId: string | undefined,
  now: Date,
  ttlMs: number,
  execute: () => Promise<IdempotentResult>,
): Promise<IdempotentResult> {
  const rawKey = request.headers['idempotency-key'];
  if (rawKey === undefined) return execute();

  const key = Array.isArray(rawKey) ? rawKey[0] : rawKey;
  if (!key || key.length === 0 || key.length > LIMITS.maxIdempotencyKeyLength) {
    throw apiErrors.validation('Idempotency-Key must be between 1 and 200 characters');
  }

  const route = request.url.split('?')[0] ?? request.url;
  const scopeKey = `${userId ?? 'anon'}:${request.method}:${route}:${key}`;
  const requestHash = sha256(JSON.stringify(request.body ?? null));

  let pending = inFlight.get(store);
  if (!pending) {
    pending = new Map();
    inFlight.set(store, pending);
  }
  const previous = pending.get(scopeKey);
  let release!: () => void;
  const current = new Promise<void>((resolve) => { release = resolve; });
  pending.set(scopeKey, current);
  if (previous) await previous;
  try {
    const existing = await store.getIdempotency(scopeKey, now, ttlMs);
    if (existing) {
      if (existing.requestHash !== requestHash) {
        throw apiErrors.conflict('Idempotency-Key was reused with a different request body');
      }
      return { statusCode: existing.statusCode, data: existing.responseData };
    }

    const result = await execute();
    await store.saveIdempotency({
      scopeKey,
      requestHash,
      statusCode: result.statusCode,
      responseData: result.data,
      createdAt: now,
    });
    return result;
  } finally {
    if (pending.get(scopeKey) === current) pending.delete(scopeKey);
    release();
  }
}

export function encodeCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ o: offset }), 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string | undefined): number {
  if (!cursor) return 0;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { o?: unknown };
    if (typeof parsed.o !== 'number' || !Number.isInteger(parsed.o) || parsed.o < 0) {
      throw new Error('bad cursor');
    }
    return parsed.o;
  } catch {
    throw apiErrors.validation('Invalid pagination cursor');
  }
}
