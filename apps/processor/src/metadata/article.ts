import * as cheerio from 'cheerio';
import { Metadata } from '.';

function assertPublicUrl(url: URL) {
  const host = url.hostname.replace(/\.$/, '');

  if (
    !['http:', 'https:'].includes(url.protocol) ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.startsWith('[') || // IPv6 address
    /^\d+(\.\d+){3}$/.test(host) // IPv4 address
  ) {
    throw new Error('URL not allowed');
  }
}

async function safeFetch(link: string) {
  let url = new URL(link);

  for (let i = 0; i <= 5; i++) {
    assertPublicUrl(url);

    const response = await fetch(url.href, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/137.0 Safari/537.36',
        Accept: 'text/html',
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });

    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      url = new URL(location, url);
      continue;
    }

    return { response, url };
  }

  throw new Error('Too many redirects');
}

function pickMetadata(meta: Partial<Metadata>): Metadata | null {
  const title = meta.title?.trim();
  const description = meta.description?.trim();
  const siteName = meta.siteName?.trim();
  const author = meta.author?.trim();
  const imageUrl = meta.imageUrl?.trim();
  const searchableText =
    meta.searchableText?.trim() ||
    [title, description, author, siteName].filter(Boolean).join(' ');

  if (!searchableText) return null;

  return {
    title: title || undefined,
    description,
    searchableText,
    imageUrl,
    siteName,
    author,
  };
}

async function getOEmbedMetadata(
  pageUrl: URL,
  $: cheerio.CheerioAPI,
): Promise<Metadata | null> {
  try {
    const href = $('link[type="application/json+oembed"]')
      .first()
      .attr('href')
      ?.trim();
    if (!href) return null;
    const oembedUrl = new URL(href, pageUrl.href);
    if (!isPublicHttpUrl(oembedUrl.href)) return null;

    const response = await fetch(oembedUrl.href, {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;

    const data = (await response.json()) as {
      title?: string;
      author_name?: string;
      provider_name?: string;
      thumbnail_url?: string;
    };

    return pickMetadata({
      title: data.title,
      author: data.author_name,
      siteName: data.provider_name,
      imageUrl: data.thumbnail_url,
      description: data.title,
    });
  } catch {
    return null;
  }
}

async function getMicrolinkMetadata(link: string): Promise<Metadata | null> {
  try {
    const response = await fetch(
      `https://api.microlink.io/?url=${encodeURIComponent(link)}`,
      { signal: AbortSignal.timeout(12000) },
    );
    if (!response.ok) return null;

    const data = (await response.json()) as {
      status?: string;
      data?: {
        title?: string;
        description?: string;
        author?: string;
        publisher?: string;
        image?: { url?: string } | string;
        logo?: { url?: string } | string;
      };
    };
    if (data.status !== 'success' || !data.data) return null;

    const imageUrl =
      typeof data.data.image === 'string'
        ? data.data.image
        : data.data.image?.url;
    const logo =
      typeof data.data.logo === 'string' ? data.data.logo : data.data.logo?.url;

    return pickMetadata({
      title: data.data.title,
      description: data.data.description,
      author: data.data.author,
      siteName: data.data.publisher,
      imageUrl: imageUrl || logo,
    });
  } catch {
    return null;
  }
}

function isPublicHttpUrl(link: string) {
  try {
    const url = new URL(link);
    const host = url.hostname.replace(/\.$/, '');
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      host !== 'localhost' &&
      !host.endsWith('.localhost') &&
      !host.startsWith('[') &&
      !/^\d+(\.\d+){3}$/.test(host)
    );
  } catch {
    return false;
  }
}

export async function getArticleMetadata(
  link: string,
): Promise<Metadata | null> {
  if (!isPublicHttpUrl(link)) return null;

  try {
    const { response, url } = await safeFetch(link);
    const type = response.headers.get('content-type') ?? '';

    if (
      !response.ok ||
      (!type.includes('text/html') && !type.includes('application/xhtml+xml'))
    ) {
      console.warn('Metadata fetch failed:', response.status, link);
      return await getMicrolinkMetadata(link);
    }

    const $ = cheerio.load(await response.text());
    const meta = (name: string) =>
      $(`meta[property="${name}"], meta[name="${name}"]`)
        .first()
        .attr('content')
        ?.trim();

    const title = meta('og:title') || $('title').first().text().trim();
    const description = meta('og:description') || meta('description');
    const siteName = meta('og:site_name');
    const author = meta('author') || meta('article:author');
    const rawImage = meta('og:image') || meta('twitter:image');
    const imageUrl =
      rawImage && URL.canParse(rawImage, url.href)
        ? new URL(rawImage, url.href).href
        : undefined;

    const metadata = pickMetadata({
      title,
      description,
      searchableText: [title, description, author, siteName]
        .filter(Boolean)
        .join(' '),
      imageUrl,
      siteName,
      author,
    });

    if (metadata?.imageUrl) return metadata;

    const oembed = await getOEmbedMetadata(url, $);
    if (oembed?.imageUrl) {
      return {
        ...(metadata ?? oembed),
        imageUrl: oembed.imageUrl,
        siteName: metadata?.siteName || oembed.siteName,
        author: metadata?.author || oembed.author,
        description: metadata?.description || oembed.description,
        searchableText: metadata?.searchableText || oembed.searchableText,
      };
    }

    const fallback = await getMicrolinkMetadata(link);
    if (metadata && fallback?.imageUrl) {
      return {
        ...metadata,
        imageUrl: fallback.imageUrl,
        siteName: metadata.siteName || fallback.siteName,
        author: metadata.author || fallback.author,
        description: metadata.description || fallback.description,
      };
    }

    return metadata ?? fallback;
  } catch (error) {
    console.error('Error fetching article metadata:', error);
    return await getMicrolinkMetadata(link);
  }
}
