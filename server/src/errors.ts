import type { z } from 'zod';

/** An error that is safe to show to the client as `{ error: { code, message } }`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, code = 'BAD_REQUEST') => new ApiError(400, code, message);
export const unauthorized = (message = 'Please sign in to continue') =>
  new ApiError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = "You don't have access to this", code = 'FORBIDDEN') =>
  new ApiError(403, code, message);
export const notFound = (what = 'That item') => new ApiError(404, 'NOT_FOUND', `${what} was not found`);
export const conflict = (message: string, code = 'CONFLICT') => new ApiError(409, code, message);

/** Validates untrusted input, turning the first problem into a 400. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue.path.join('.');
  throw new ApiError(400, 'VALIDATION', field ? `${field}: ${issue.message}` : issue.message);
}

export const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
