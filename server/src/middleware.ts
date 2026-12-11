import type { Role } from '@healthbooker/shared';
import type { ErrorRequestHandler, Request, RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { isValidObjectId } from 'mongoose';
import { clearSessionCookie, readSession, SESSION_COOKIE, setSessionCookie } from './auth/session';
import { env } from './env';
import { ApiError, forbidden, notFound, unauthorized } from './errors';
import { logger } from './logger';
import { User, type UserDoc } from './models';

declare module 'express-serve-static-core' {
  interface Request {
    user?: UserDoc;
  }
}

/** Attaches the signed-in user, if any. A bad session is cleared rather than rejected here. */
export const loadUser: RequestHandler = async (req, res, next) => {
  const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
  if (!token) return next();

  const session = await readSession(token);
  const user = session && isValidObjectId(session.userId) ? await User.findById(session.userId) : null;
  if (!session || !user || user.status === 'suspended') {
    clearSessionCookie(res);
    return next();
  }
  if (session.needsRenewal) await setSessionCookie(res, user.id);
  req.user = user;
  next();
};

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.user) throw unauthorized();
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role as Role)) throw forbidden();
    next();
  };

export function currentUser(req: Request): UserDoc {
  if (!req.user) throw unauthorized();
  return req.user;
}

/** Reads a route id, answering 404 for anything that can't be a database id. */
export function idParam(req: Request, name = 'id'): string {
  const value = String(req.params[name]);
  if (!/^[a-f\d]{24}$/i.test(value)) throw notFound();
  return value;
}

export const limit = (max: number, windowMinutes: number, message: string) =>
  rateLimit({
    windowMs: windowMinutes * 60_000,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => env.rateLimitDisabled,
    handler: (_req, res) => {
      res.status(429).json({ error: { code: 'RATE_LIMITED', message } });
    },
  });

export const apiNotFound: RequestHandler = (req, res) => {
  res
    .status(404)
    .json({ error: { code: 'NOT_FOUND', message: `No API route for ${req.method} ${req.originalUrl}` } });
};

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  // Errors raised by Express itself, such as a malformed JSON body.
  const status = Number((error as { status?: number }).status);
  if (status >= 400 && status < 500) {
    res.status(status).json({ error: { code: 'BAD_REQUEST', message: 'The request could not be read' } });
    return;
  }
  logger.error({ err: error, url: req.originalUrl }, 'Unhandled error');
  res
    .status(500)
    .json({
      error: { code: 'SERVER_ERROR', message: 'Something went wrong on our side. Please try again.' },
    });
};
