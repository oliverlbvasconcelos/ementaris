import type { NextFunction, Request, Response } from 'express';
import { getRateLimitConfig } from './runtime-config';

interface WindowEntry {
  count: number;
  resetAt: number;
}

const MAX_TRACKED_KEYS = 10_000;

export function createRateLimitMiddleware() {
  const buckets = new Map<string, WindowEntry>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const cfg = getRateLimitConfig();
    if (!cfg.enabled) {
      next();
      return;
    }

    const now = Date.now();
    const path = req.path || '';
    let bucketName = 'general';
    let limit = cfg.generalMax;

    if (path.includes('/admin/instance/mail-settings/test') && req.method === 'POST') {
      bucketName = 'mail_test';
      limit = 5;
    } else if (
      path.includes('/auth/login') ||
      path.includes('/auth/register') ||
      path.includes('/auth/forgot-password') ||
      path.includes('/auth/reset-password') ||
      path.includes('/classes/join')
    ) {
      bucketName = 'auth';
      limit = cfg.authMax;
    } else if (path.includes('/demo/sessions') && req.method === 'POST') {
      bucketName = 'demo';
      limit = cfg.demoMax;
    }

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucketName}:${ip}`;

    if (buckets.size >= MAX_TRACKED_KEYS) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) {
          buckets.delete(k);
        }
      }
      if (buckets.size >= MAX_TRACKED_KEYS) {
        const firstKey = buckets.keys().next().value;
        if (firstKey) buckets.delete(firstKey);
      }
    }

    const current = buckets.get(key);
    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + cfg.windowMs });
      res.setHeader('X-RateLimit-Limit', String(limit));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, limit - 1)));
      next();
      return;
    }

    current.count += 1;
    const remaining = Math.max(0, limit - current.count);
    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (current.count > limit) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        statusCode: 429,
        error: 'Too Many Requests',
        message: `Rate limit exceeded. Retry in ${retryAfterSec}s.`,
      });
      return;
    }

    next();
  };
}
