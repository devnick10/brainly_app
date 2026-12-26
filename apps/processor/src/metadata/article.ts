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

export async function getArticleMetadata(
  link: string,
): Promise<Metadata | null> {
  try {
    const { response, url } = await safeFetch(link);
    const type = response.headers.get('content-type') ?? '';

    if (
      !response.ok ||
      (!type.includes('text/html') && !type.includes('application/xhtml+xml'))
    ) {
      console.warn('Metadata fetch failed:', response.status, link);
      return null;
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

    const searchableText = [title, description, author, siteName]
      .filter(Boolean)
      .join(' ');

    return {
      title: title || undefined,
      description,
      searchableText,
      imageUrl,
      siteName,
      author,
    };
  } catch (error) {
    console.error('Error fetching article metadata:', error);
    return null;
  }
}
