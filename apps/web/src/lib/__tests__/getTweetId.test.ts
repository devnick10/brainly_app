import { describe, it, expect } from 'vitest';
import { getTweetId } from '../getTweetId';

describe('getTweetId', () => {
  it('extracts the ID from an x.com link', () => {
    expect(getTweetId('https://x.com/user/status/1234567890')).toBe(
      '1234567890',
    );
  });

  it('extracts the ID from a twitter.com link with query params', () => {
    expect(
      getTweetId('https://twitter.com/user/status/987654321?s=20&t=abc'),
    ).toBe('987654321');
  });

  it('extracts the ID from an x.com web status link', () => {
    expect(getTweetId('https://x.com/i/web/status/555555')).toBe('555555');
  });

  it('extracts the ID from pasted embed code', () => {
    const embed = `<blockquote class="twitter-tweet"><p lang="en">Hello</p>&mdash; User (@user) <a href="https://twitter.com/user/status/424242?ref_src=twsrc%5Etfw">January 1, 2026</a></blockquote> <script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>`;

    expect(getTweetId(embed)).toBe('424242');
  });

  it('returns null for a bad link', () => {
    expect(getTweetId('https://example.com/article')).toBeNull();
    expect(getTweetId('https://x.com/user/status/not-an-id')).toBeNull();
    expect(getTweetId('https://notx.com/user/status/123456')).toBeNull();
    expect(getTweetId('')).toBeNull();
  });
});
