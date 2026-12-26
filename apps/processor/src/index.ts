import { createPrismaClient } from '@brainly/db';
import { MessageBatch } from '@cloudflare/workers-types';
import { ExecutionContext, Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { consumeContentQueue } from './consumer';
import { healthRouter } from './routes/health';
import { AppContext, Bindings } from './types';

const app = new Hono();

app.use(
  '/api/*',
  createMiddleware<AppContext>(async (c, next) => {
    const prisma = createPrismaClient(c.env.DATABASE_URL);
    c.set('prisma', prisma);
    await next();
    await prisma.$disconnect();
  }),
);

app.route('/api/health', healthRouter);

export default {
  fetch: app.fetch,
  // This is the queue handler for the CONTENT_QUEUE
  async queue(
    batch: MessageBatch<{ contentId: string }>,
    env: Bindings,
    ctx: ExecutionContext,
  ) {
    await consumeContentQueue(batch, env);
  },
};
