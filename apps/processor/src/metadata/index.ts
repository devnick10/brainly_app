import { getYoutubeMetadata } from './youtube';
import { getTwitterMetadata } from './twitter';
import { getArticleMetadata } from './article';

export interface Metadata {
  title?: string;
  description?: string;
  searchableText: string;
  imageUrl?: string;
  siteName?: string;
  author?: string;
}

export type SupportedContentType =
  'YOUTUBE' | 'TWITTER' | 'ARTICLE' | 'DOCUMENT';

export interface MetadataInput {
  type: SupportedContentType;
  link: string;
  title: string;
  description?: string | null;
}

const YOUTUBE_ID =
  /(?:youtube\.com\/(?:watch\?(?:[^&\s]*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i;

const TWEET_URL =
  /(?:^|[/.@])(?:x|twitter)\.com\/(?:[^"'<>\s?/#]+\/)*status\/(\d+)/i;

export function normalizeContentLink(input: MetadataInput): string {
  if (input.type === 'YOUTUBE') {
    const videoId = input.link.match(YOUTUBE_ID)?.[1];
    return videoId ? `https://www.youtube.com/watch?v=${videoId}` : input.link;
  }

  if (input.type === 'TWITTER') {
    const tweetId = input.link.match(TWEET_URL)?.[1];
    return tweetId ? `https://x.com/i/status/${tweetId}` : input.link;
  }

  return input.link;
}

export async function getContentMetadata(
  input: MetadataInput,
): Promise<Metadata | null> {
  const link = normalizeContentLink(input);

  switch (input.type) {
    case 'YOUTUBE':
      return getYoutubeMetadata(link);
    case 'TWITTER':
      return getTwitterMetadata(link);
    case 'ARTICLE':
      return getArticleMetadata(link);
    case 'DOCUMENT':
      return null;
  }
}
