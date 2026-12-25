import * as cheerio from 'cheerio';
import { lookup } from 'node:dns/promises';
import { BlockList } from 'node:net';
import { Metadata } from '.';

const blocked = new BlockList();
[
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
].forEach(([ip, bits]) => blocked.addSubnet(ip as string, bits as number));
blocked.addAddress('::', 'ipv6');
blocked.addAddress('::1', 'ipv6');
blocked.addSubnet('fc00::', 7, 'ipv6');
blocked.addSubnet('fe80::', 10, 'ipv6');

async function assertPublicUrl(url: URL) {
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only http and https are allowed');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = await lookup(host, { all: true });
  const isPrivate = addresses.some((a) =>
    blocked.check(a.address, a.family === 6 ? 'ipv6' : 'ipv4'),
  );
  if (isPrivate) throw new Error('Private address blocked');
}

async function safeFetch(link: string) {
  let url = new URL(link);
  const signal = AbortSignal.timeout(8000);

  for (let i = 0; i <= 5; i++) {
    await assertPublicUrl(url);
    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/137.0 Safari/537.36',
        Accept: 'text/html',
      },
      redirect: 'manual',
      signal,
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

    if (!response.ok || !type.includes('text/html')) {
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
      rawImage && URL.canParse(rawImage, url)
        ? new URL(rawImage, url).href
        : undefined;

    return {
      title,
      description,
      searchableText: [title, description, author, siteName]
        .filter(Boolean)
        .join(' '),
      imageUrl,
      siteName,
      author,
    };
  } catch (error) {
    console.error('Error fetching article metadata:', error);
    return null;
  }
}
