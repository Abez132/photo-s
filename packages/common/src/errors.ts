/**
 * Domain error that every component serialises as
 * `{ error: { code, message, details } }` (see openapi/common components).
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'BAD_REQUEST', message, details);

export const unauthorized = (message = 'Authentication required') =>
  new AppError(401, 'UNAUTHORIZED', message);

export const forbidden = (message = 'You do not have access to this resource') =>
  new AppError(403, 'FORBIDDEN', message);

export const notFound = (message = 'Resource not found') => new AppError(404, 'NOT_FOUND', message);

export const conflict = (message: string, details?: unknown) =>
  new AppError(409, 'CONFLICT', message, details);

export const gone = (message = 'This link is no longer available') =>
  new AppError(410, 'GONE', message);

/**
 * Free-plan limit reached. The UI catches the 402 and points the user at the
 * Premium upgrade on their account page.
 */
export const premiumRequired = (
  resource: 'ALBUM' | 'PHOTO',
  limit: number,
  message?: string,
) =>
  new AppError(
    402,
    'PREMIUM_REQUIRED',
    message ??
      (resource === 'ALBUM'
        ? `The Free plan includes ${limit} albums. Upgrade to Premium to create more.`
        : `The Free plan includes up to ${limit} photos per album. Upgrade to Premium to add more.`),
    { resource, limit, tier: 'FREE', upgrade: '/account' },
  );

export const unprocessable = (message: string, details?: unknown) =>
  new AppError(422, 'VALIDATION_ERROR', message, details);

export const upstream = (component: string, message: string, details?: unknown) =>
  new AppError(502, 'UPSTREAM_ERROR', `${component} component failed: ${message}`, details);

export const timeout = (component: string, ms: number) =>
  new AppError(504, 'UPSTREAM_TIMEOUT', `${component} component did not answer within ${ms} ms`);

/** Type guard used by the shared error handler. */
export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
