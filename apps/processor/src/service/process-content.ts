import { generateEmbedding } from '@brainly/ai';
import { ExtendedPrismaClient } from '@brainly/db';
import { Bindings } from '../types';
import { getMetadata } from '../metadata';

export async function processContent(
  contentId: string,
  prisma: ExtendedPrismaClient,
  env: Bindings,
) {
  const content = await prisma.content.findFirst({
    where: { id: contentId },
  });

  if (!content || content.status !== 'PROCESSING') {
    return;
  }

  const tweetUrl =
    content.type === 'TWITTER'
      ? content.link.match(
          /(?:^|[/.@])(?:x|twitter)\.com\/(?:[^"'<>\s?/#]+\/)*status\/\d+/i,
        )?.[0]
      : undefined;
  const link = tweetUrl
    ? `https://${tweetUrl.replace(/^[/.@]+/, '')}`
    : content.link;

  try {
    const metadata = await getMetadata(link);
    const searchableText =
      metadata?.searchableText ??
      (content.type === 'TWITTER'
        ? `${content.title} ${content.description ?? ''}`
        : null);

    if (!searchableText) {
      throw new Error(`Failed to fetch metadata for URL: ${content.link}`);
    }

    const embedding = await generateEmbedding(searchableText, env.AI);

    if (
      !Array.isArray(embedding) ||
      !embedding.every((v) => typeof v === 'number' && isFinite(v))
    ) {
      throw new Error('Invalid embedding generated');
    }

    const embeddingStr = `[${embedding.join(',')}]`;
    const imageUrl =
      content.type === 'TWITTER' ? null : (metadata?.imageUrl ?? null);

    await prisma.$executeRaw`
      UPDATE "Content"
      SET
        embedding = ${embeddingStr}::vector,
        "link" = ${link},
        "searchableText" = ${searchableText},
        "description" = ${metadata?.description ?? content.description},
        "imageUrl" = ${imageUrl},
        "siteName" = ${metadata?.siteName ?? null},
        author = ${metadata?.author ?? null},
        "status" = 'COMPLETED'
      WHERE id = ${content.id};
    `;
  } catch (error) {
    await prisma.content.updateMany({
      where: { id: contentId, status: 'PROCESSING' },
      data: { status: 'FAILED' },
    });
    throw error;
  }
}
