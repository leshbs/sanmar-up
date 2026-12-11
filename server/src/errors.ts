import type { ApiErrorCode, ApiFailure } from '@sanmar/shared';
import { API_VERSION } from '@sanmar/shared';

/**
 * Domain error translated at the HTTP boundary. `details` must never contain
 * passwords, tokens, quiz answers, stack traces or private data.
 */
export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: ApiErrorCode;
  readonly details?: unknown;

  constructor(statusCode: number, code: ApiErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export const apiErrors = {
  validation: (details?: unknown) =>
    new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed', details),
  unauthenticated: (message = 'Authentication required') =>
    new ApiError(401, 'UNAUTHENTICATED', message),
  forbidden: (message = 'You do not have access to this resource') =>
    new ApiError(403, 'FORBIDDEN', message),
  notFound: (message = 'Resource not found') => new ApiError(404, 'NOT_FOUND', message),
  conflict: (message: string, details?: unknown) =>
    new ApiError(409, 'CONFLICT', message, details),
  expired: (message = 'Resource has expired') => new ApiError(410, 'EXPIRED', message),
  rateLimited: (message = 'Too many requests', details?: unknown) =>
    new ApiError(429, 'RATE_LIMITED', message, details),
  internal: (message = 'Internal server error') => new ApiError(500, 'INTERNAL_ERROR', message),
};

export function apiFailure(
  requestId: string,
  error: { code: string; message: string; details?: unknown },
): ApiFailure {
  return {
    error: {
      code: error.code,
      message: error.message,
      ...(error.details === undefined ? {} : { details: error.details }),
    },
    meta: { requestId, apiVersion: API_VERSION },
  };
}
