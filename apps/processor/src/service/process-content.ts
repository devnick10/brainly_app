import { generateEmbedding } from '@brainly/ai';
import { ExtendedPrismaClient } from '@brainly/db';
import { Bindings } from '../types';
import { getContentMetadata, normalizeContentLink } from '../metadata';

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

  const link = normalizeContentLink(content);
  const metadata = await getContentMetadata(content);
  const fallbackText = [content.title, content.description]
    .filter(Boolean)
    .join(' ')
    .trim();
  const searchableText = metadata?.searchableText?.trim() || fallbackText;

  if (!searchableText) {
    throw new Error(`No searchable text available for content: ${content.id}`);
  }

  const embedding = await generateEmbedding(
    searchableText.slice(0, 2000),
    env.AI,
  );

  if (
    !Array.isArray(embedding) ||
    !embedding.every((v) => typeof v === 'number' && isFinite(v))
  ) {
    throw new Error('Invalid embedding generated');
  }

  const embeddingStr = `[${embedding.join(',')}]`;
  const imageUrl =
    content.type === 'TWITTER' || content.type === 'DOCUMENT'
      ? null
      : (metadata?.imageUrl ?? null);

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
}
