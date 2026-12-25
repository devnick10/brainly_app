import { getYoutubeMetadata } from './youtube';
import { getArticleMetadata } from './article';

export interface Metadata {
  title: string;
  description?: string;
  searchableText: string;
  imageUrl?: string;
  siteName?: string;
  author?: string;
}

function isYoutubeHostname(hostname: string): boolean {
  return (
    hostname === 'youtube.com' ||
    hostname.endsWith('.youtube.com') ||
    hostname === 'youtu.be' ||
    hostname.endsWith('.youtu.be')
  );
}

export async function getMetadata(url: string): Promise<Metadata | null> {
  let hostname: string;

  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }

  if (isYoutubeHostname(hostname)) {
    return getYoutubeMetadata(url);
  }

  return getArticleMetadata(url);
}
