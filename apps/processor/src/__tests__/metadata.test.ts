import { afterEach, describe, expect, it, vi } from 'vitest';
import { getArticleMetadata } from '../metadata/article';
import { getTwitterMetadata } from '../metadata/twitter';
import { getYoutubeMetadata } from '../metadata/youtube';
import { getContentMetadata, normalizeContentLink } from '../metadata';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

function htmlResponse(html: string, status = 200, contentType = 'text/html') {
  return new Response(html, {
    status,
    headers: { 'content-type': contentType },
  });
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('normalizeContentLink', () => {
  it('normalizes youtube urls to canonical watch url', () => {
    expect(
      normalizeContentLink({
        type: 'YOUTUBE',
        link: 'https://youtu.be/dQw4w9WgXcQ?si=abc',
        title: 't',
      }),
    ).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });

  it('normalizes twitter/x urls to x status url', () => {
    expect(
      normalizeContentLink({
        type: 'TWITTER',
        link: 'https://twitter.com/user/status/12345?s=20',
        title: 't',
      }),
    ).toBe('https://x.com/i/status/12345');
  });
});

describe('getYoutubeMetadata', () => {
  it('maps oembed response', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        title: 'Video title',
        author_name: 'Author',
        provider_name: 'YouTube',
        thumbnail_url: 'https://img.test/thumb.jpg',
      }),
    ) as typeof fetch;

    const result = await getYoutubeMetadata(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    );

    expect(result).toMatchObject({
      title: 'Video title',
      author: 'Author',
      siteName: 'YouTube',
      imageUrl: 'https://img.test/thumb.jpg',
    });
    expect(result?.searchableText).toContain('Video title');
  });

  it('returns null on fetch failure', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response('nope', { status: 404 })) as typeof fetch;
    await expect(
      getYoutubeMetadata('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    ).resolves.toBeNull();
  });
});

describe('getTwitterMetadata', () => {
  it('extracts text from oembed html', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        author_name: 'Jane',
        provider_name: 'X',
        html: '<blockquote><p>Hello <a>#world</a></p></blockquote>',
      }),
    ) as typeof fetch;

    const result = await getTwitterMetadata('https://x.com/i/status/1');

    expect(result).toMatchObject({
      title: 'Post by Jane',
      author: 'Jane',
      siteName: 'X',
      description: 'Hello #world',
    });
    expect(result?.searchableText).toContain('Hello #world');
  });
});

describe('getArticleMetadata', () => {
  it('extracts open graph metadata from html', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      htmlResponse(`
        <html><head>
          <meta property="og:title" content="OG title" />
          <meta property="og:description" content="OG desc" />
          <meta property="og:image" content="/img.png" />
          <meta property="og:site_name" content="Example" />
          <meta name="author" content="Alice" />
        </head></html>
      `),
    ) as typeof fetch;

    const result = await getArticleMetadata('https://example.com/post');

    expect(result).toEqual({
      title: 'OG title',
      description: 'OG desc',
      searchableText: 'OG title OG desc Alice Example',
      imageUrl: 'https://example.com/img.png',
      siteName: 'Example',
      author: 'Alice',
    });
  });

  it('falls back to microlink when page fetch is blocked', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(htmlResponse('blocked', 403))
      .mockResolvedValueOnce(
        jsonResponse({
          status: 'success',
          data: {
            title: 'Medium post',
            description: 'A guide',
            author: 'Shivam',
            publisher: 'Medium',
            image: { url: 'https://img.test/cover.png' },
          },
        }),
      ) as typeof fetch;

    const result = await getArticleMetadata(
      'https://medium.com/@u/system-design',
    );

    expect(result).toMatchObject({
      title: 'Medium post',
      description: 'A guide',
      author: 'Shivam',
      siteName: 'Medium',
      imageUrl: 'https://img.test/cover.png',
    });
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it('returns null for non-public urls', async () => {
    globalThis.fetch = vi.fn() as typeof fetch;
    await expect(getArticleMetadata('http://127.0.0.1/x')).resolves.toBeNull();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe('getContentMetadata', () => {
  it('returns null for document type', async () => {
    globalThis.fetch = vi.fn() as typeof fetch;
    await expect(
      getContentMetadata({
        type: 'DOCUMENT',
        link: 'https://x.test/a.pdf',
        title: 'Doc',
      }),
    ).resolves.toBeNull();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
