import type { Response } from 'express';

export const SESSION_COOKIE_NAME = 'ementaris_session';

export function parseSessionCookie(cookieHeader?: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      const value = part.slice(idx + 1).trim();
      if (!value) return null;
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

function resolveCookieOptions(expiresAt?: Date): {
  httpOnly: true;
  path: '/';
  sameSite: 'lax' | 'none' | 'strict';
  secure: boolean;
  expires?: Date;
  domain?: string;
} {
  const isProd = process.env.NODE_ENV === 'production';
  const rawSameSite = (process.env.COOKIE_SAMESITE || '').trim().toLowerCase();
  const sameSite: 'lax' | 'none' | 'strict' =
    rawSameSite === 'none' || rawSameSite === 'strict' || rawSameSite === 'lax'
      ? rawSameSite
      : isProd
        ? 'none'
        : 'lax';

  const secure =
    sameSite === 'none' ||
    process.env.COOKIE_SECURE === 'true' ||
    (isProd && process.env.COOKIE_SECURE !== 'false');

  const domain = process.env.COOKIE_DOMAIN?.trim() || undefined;

  return {
    httpOnly: true,
    path: '/',
    sameSite,
    secure,
    ...(expiresAt ? { expires: expiresAt } : {}),
    ...(domain ? { domain } : {}),
  };
}

export function setSessionCookie(res: Response, token: string, expiresAtIso: string): void {
  const expiresAt = new Date(expiresAtIso);
  res.cookie(SESSION_COOKIE_NAME, token, resolveCookieOptions(expiresAt));
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, resolveCookieOptions());
}
