import { createPrismaClient } from '@brainly/db';
import type { MessageBatch } from '@cloudflare/workers-types';
import { Bindings } from './types';
import { processContent } from './service/process-content';

export async function consumeContentQueue(
  batch: MessageBatch<{ contentId: string }>,
  env: Bindings,
) {
  const prisma = createPrismaClient(env.DATABASE_URL);
  try {
    for (const message of batch.messages) {
      try {
        await processContent(message.body.contentId, prisma, env);
        message.ack();
      } catch (error) {
        console.error(
          `Failed to process content ${message.body.contentId}`,
          error,
        );

        // 1 first attempt + 3 retries (the default max_retries)
        if (message.attempts <= 3) {
          message.retry({ delaySeconds: 30 });
        } else {
          await prisma.content.updateMany({
            where: { id: message.body.contentId, status: 'PROCESSING' },
            data: { status: 'FAILED' },
          });
          message.ack();
        }
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}
