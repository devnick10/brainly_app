import { createMiddleware } from 'hono/factory';
import { jwtVerify } from 'jose';
import { AppContext } from '../types';
import { HTTPException } from 'hono/http-exception';

export const authMiddleware = createMiddleware<AppContext>(async (c, next) => {
  const [scheme, token] = c.req.header('Authorization')?.split(' ') ?? [];
  if (scheme !== 'Bearer' || !token) {
    throw new HTTPException(401, { message: 'Unauthorized' });
  }

  try {
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(c.env.ACCESS_TOKEN_SECRET),
    );
    if (!payload.sub) {
      throw new HTTPException(401, { message: 'Unauthorized' });
    }
    c.set('userId', payload.sub);
  } catch (error) {
    if (error instanceof Error && error.name === 'JWTExpired') {
      throw new HTTPException(401, {
        message: 'Token expired',
        cause: 'AUTH_TOKEN_EXPIRED',
      });
    }
    throw new HTTPException(401, { message: 'Unauthorized' });
  }

  await next();
});
