import { createHash, randomBytes, randomUUID } from 'node:crypto';

export function newId(prefix: string): string {
  return `${prefix}_${randomUUID().replaceAll('-', '')}`;
}

/** Opaque 128-bit session seed, hex encoded. */
export function newSeed(): string {
  return randomBytes(16).toString('hex');
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Opaque, URL-safe token (used for refresh tokens and idempotency keys if needed). */
export function randomToken(bytes = 48): string {
  return randomBytes(bytes).toString('base64url');
}
