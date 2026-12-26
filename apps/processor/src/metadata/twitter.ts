import * as cheerio from 'cheerio';
import type { Metadata } from './index';

interface TwitterOEmbedResponse {
  author_name?: string;
  provider_name?: string;
  html?: string;
}

export async function getTwitterMetadata(
  url: string,
): Promise<Metadata | null> {
  try {
    const response = await fetch(
      `https://publish.twitter.com/oembed?url=${encodeURIComponent(
        url,
      )}&omit_script=true`,
      { signal: AbortSignal.timeout(8000) },
    );

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as TwitterOEmbedResponse;
    const text = data.html ? cheerio.load(data.html).text().trim() : '';

    return {
      title: data.author_name ? `Post by ${data.author_name}` : undefined,
      author: data.author_name,
      siteName: data.provider_name ?? 'X',
      description: text || undefined,
      searchableText: [text, data.author_name, data.provider_name]
        .filter(Boolean)
        .join(' '),
    };
  } catch {
    return null;
  }
}
