import { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { AppContext } from '../types';
const RATE_LIMIT_WINDOW = 60; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 60; // 60 requests/minute/IP

const FORWARDED_HEADERS = [
  'X-RateLimit-Limit',
  'X-RateLimit-Remaining',
  'X-RateLimit-Reset',
  'Retry-After',
] as const;

interface RateLimitPayload {
  key: (c: Context<AppContext>) => string | undefined;
  limit: number;
  window: number;
}

export const rateLimit = ({ key, limit, window }: RateLimitPayload) =>
  createMiddleware<AppContext>(async (c, next) => {
    if (!key(c)) {
      return c.json({ message: 'Rate limit key is undefined' }, 400);
    }

    const rateLimitKey = key(c) as string;
    const id = c.env.RATE_LIMITER.idFromName(rateLimitKey);
    const stub = c.env.RATE_LIMITER.get(id);

    /** We call the Durable Object to check the rate limit , that logic in RateLimiter class */

    const res = await stub.fetch('https://rate-limit/check', {
      method: 'POST',
      body: JSON.stringify({
        limit,
        window,
      }),
    });

    /** Let the client see its own budget so it can back off before hitting 429 */

    for (const header of FORWARDED_HEADERS) {
      const value = res.headers.get(header);

      if (value !== null) c.header(header, value);
    }

    if (!res.ok) {
      return c.json({ message: 'Too many requests' }, 429);
    }

    await next();
  });

export function createRateLimit(
  limit = RATE_LIMIT_MAX_REQUESTS,
  window = RATE_LIMIT_WINDOW,
) {
  return rateLimit({
    key: (c) => c.req.header('CF-Connecting-IP'),
    limit,
    window,
  });
}
