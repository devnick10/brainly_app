import { Hono } from 'hono';
import { AppContext } from '../types';

const retryRouter = new Hono<AppContext>();

retryRouter.post('/:contentId', async (c) => {
  const contentId = c.req.param('contentId');
  const userId = c.get('userId'); // match your auth middleware
  const prisma = c.get('prisma');

  if (!userId) {
    return c.json({ message: 'Unauthorized' }, 401);
  }

  try {
    const result = await prisma.content.updateMany({
      where: { id: contentId, userId, status: 'FAILED' },
      data: { status: 'PROCESSING' },
    });

    if (result.count === 0) {
      return c.json({ message: 'Content not found or not failed' }, 409);
    }

    try {
      await c.env.CONTENT_QUEUE.send({ contentId });
    } catch (error) {
      await prisma.content.updateMany({
        where: { id: contentId, userId, status: 'PROCESSING' },
        data: { status: 'FAILED' },
      });
      throw error;
    }

    return c.json({ message: 'Retry queued', contentId }, 202);
  } catch (error) {
    console.error('Retry failed:', contentId, error);
    return c.json({ message: 'Internal server error' }, 500);
  }
});

export { retryRouter };
