import type { CookieOptions, Response } from 'express';
import { jwtVerify, SignJWT } from 'jose';
import { env } from '../env';

export const SESSION_COOKIE = 'hb_session';
const LIFETIME_DAYS = 7;
/** A session older than this is re-issued on its next use, so active users stay signed in. */
const RENEW_AFTER_SECONDS = 24 * 60 * 60;

const key = () => new TextEncoder().encode(env.sessionSecret);

const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: 'lax',
  path: '/',
});

export function signSession(userId: string, issuedAt = Math.floor(Date.now() / 1000)) {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + LIFETIME_DAYS * 24 * 60 * 60)
    .sign(key());
}

/** Returns null for a missing, expired or tampered token. */
export async function readSession(token: string) {
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ['HS256'] });
    if (!payload.sub) return null;
    const age = Math.floor(Date.now() / 1000) - (payload.iat ?? 0);
    return { userId: payload.sub, needsRenewal: age > RENEW_AFTER_SECONDS };
  } catch {
    return null;
  }
}

export async function setSessionCookie(res: Response, userId: string) {
  res.cookie(SESSION_COOKIE, await signSession(userId), {
    ...cookieOptions(),
    maxAge: LIFETIME_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, cookieOptions());
}
