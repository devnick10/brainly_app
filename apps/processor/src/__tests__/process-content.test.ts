import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  generateEmbeddingMock,
  getContentMetadataMock,
  normalizeContentLinkMock,
} = vi.hoisted(() => ({
  generateEmbeddingMock: vi.fn(),
  getContentMetadataMock: vi.fn(),
  normalizeContentLinkMock: vi.fn((input: { link: string }) => input.link),
}));

vi.mock('@brainly/ai', () => ({
  generateEmbedding: generateEmbeddingMock,
}));

vi.mock('../metadata', () => ({
  getContentMetadata: getContentMetadataMock,
  normalizeContentLink: normalizeContentLinkMock,
}));

import { processContent } from '../service/process-content';

function makePrisma(content: any) {
  return {
    content: { findFirst: vi.fn().mockResolvedValue(content) },
    $executeRaw: vi.fn().mockResolvedValue(1),
  } as any;
}

const env = { AI: {} } as any;

describe('processContent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    normalizeContentLinkMock.mockImplementation(
      (input: { link: string }) => input.link,
    );
  });

  it('stores metadata, embedding and marks completed', async () => {
    const content = {
      id: 'c1',
      type: 'ARTICLE',
      link: 'https://example.com/a',
      title: 'Title',
      description: null,
      status: 'PROCESSING',
    };
    const prisma = makePrisma(content);
    getContentMetadataMock.mockResolvedValue({
      title: 'Meta title',
      description: 'Meta desc',
      searchableText: 'Meta title Meta desc',
      imageUrl: 'https://example.com/img.png',
      siteName: 'Example',
      author: 'Alice',
    });
    generateEmbeddingMock.mockResolvedValue([0.1, 0.2]);

    await processContent('c1', prisma, env);

    expect(generateEmbeddingMock).toHaveBeenCalledWith(
      'Meta title Meta desc',
      env.AI,
    );
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    const strings = prisma.$executeRaw.mock.calls[0][0] as string[];
    expect(strings.join(' ')).toContain('UPDATE "Content"');
  });

  it('skips non-processing content', async () => {
    const prisma = makePrisma({ id: 'c1', status: 'COMPLETED' });

    await processContent('c1', prisma, env);

    expect(getContentMetadataMock).not.toHaveBeenCalled();
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
  });

  it('falls back to title/description when metadata missing', async () => {
    const content = {
      id: 'c1',
      type: 'ARTICLE',
      link: 'https://example.com/a',
      title: 'Title',
      description: 'Desc',
      status: 'PROCESSING',
    };
    const prisma = makePrisma(content);
    getContentMetadataMock.mockResolvedValue(null);
    generateEmbeddingMock.mockResolvedValue([0.1]);

    await processContent('c1', prisma, env);

    expect(generateEmbeddingMock).toHaveBeenCalledWith('Title Desc', env.AI);
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
  });

  it('throws on invalid embedding', async () => {
    const prisma = makePrisma({
      id: 'c1',
      type: 'ARTICLE',
      link: 'https://example.com/a',
      title: 'Title',
      description: 'Desc',
      status: 'PROCESSING',
    });
    getContentMetadataMock.mockResolvedValue(null);
    generateEmbeddingMock.mockResolvedValue([1, NaN]);

    await expect(processContent('c1', prisma, env)).rejects.toThrow(
      'Invalid embedding generated',
    );
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
  });
});
