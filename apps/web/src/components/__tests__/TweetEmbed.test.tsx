import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { TweetEmbed } from '../TweetEmbed';

const createTweet = vi.fn();
const ready = vi.fn((cb: (t: unknown) => void) =>
  cb({ widgets: { createTweet } }),
);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  createTweet.mockReset();
  ready.mockClear();
});

describe('TweetEmbed', () => {
  it('creates a tweet widget from a normal link', () => {
    createTweet.mockResolvedValue(document.createElement('iframe'));
    vi.stubGlobal('twttr', { ready });

    render(<TweetEmbed link="https://x.com/user/status/123456" />);

    expect(ready).toHaveBeenCalledTimes(1);
    expect(createTweet).toHaveBeenCalledWith(
      '123456',
      expect.any(HTMLElement),
      { theme: 'dark' },
    );
    expect(screen.getByRole('link', { name: 'Open on X' })).toHaveAttribute(
      'href',
      'https://x.com/i/status/123456',
    );
  });

  it('extracts the ID from pasted embed code without injecting HTML', () => {
    createTweet.mockResolvedValue(document.createElement('iframe'));
    vi.stubGlobal('twttr', { ready });
    const embed =
      '<blockquote class="twitter-tweet"><a href="https://twitter.com/user/status/999">link</a></blockquote><script>window.__xss = true</script>';

    const { container } = render(<TweetEmbed link={embed} />);

    expect(createTweet.mock.calls[0][0]).toBe('999');
    expect(container.querySelector('script')).toBeNull();
    expect((window as unknown as { __xss?: boolean }).__xss).toBeUndefined();
  });

  it('shows the fallback for a bad link', () => {
    vi.stubGlobal('twttr', { ready });
    render(<TweetEmbed link="https://example.com/not-a-tweet" />);

    expect(createTweet).not.toHaveBeenCalled();
    expect(screen.getByText('Tweet preview unavailable')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open on X' })).toHaveAttribute(
      'href',
      'https://x.com',
    );
  });

  it('shows the fallback when widgets.js is blocked', () => {
    vi.useFakeTimers();
    vi.stubGlobal('twttr', undefined);

    render(<TweetEmbed link="https://x.com/user/status/123456" />);
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(screen.getByText('Tweet preview unavailable')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open on X' })).toBeInTheDocument();
  });

  it('renders when widgets.js loads after mount', () => {
    vi.useFakeTimers();
    vi.stubGlobal('twttr', undefined);
    createTweet.mockResolvedValue(document.createElement('iframe'));

    render(<TweetEmbed link="https://x.com/user/status/123456" />);
    vi.stubGlobal('twttr', { ready });
    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(createTweet).toHaveBeenCalledWith(
      '123456',
      expect.any(HTMLElement),
      { theme: 'dark' },
    );
  });
});
