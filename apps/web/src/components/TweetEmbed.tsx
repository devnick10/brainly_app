import { useEffect, useRef, useState } from 'react';
import { getTweetId } from '../lib/getTweetId';

interface TwitterWidgets {
  ready: (
    callback: (twitter: {
      widgets: {
        createTweet: (
          id: string,
          element: HTMLElement,
          options?: { theme?: 'light' | 'dark' },
        ) => Promise<HTMLElement | undefined>;
      };
    }) => void,
  ) => void;
}

interface TweetEmbedProps {
  link: string;
}

export function TweetEmbed({ link }: TweetEmbedProps) {
  const ref = useRef<HTMLDivElement>(null);
  const tweetId = getTweetId(link);
  const [failed, setFailed] = useState(false);
  const tweetUrl = tweetId
    ? `https://x.com/i/status/${tweetId}`
    : 'https://x.com';

  useEffect(() => {
    setFailed(false);

    const el = ref.current;
    if (!el || !tweetId) {
      setFailed(true);
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let interval: ReturnType<typeof setInterval> | undefined = undefined;
    const box = document.createElement('div');
    el.appendChild(box);

    const render = () => {
      const twttr = (window as Window & { twttr?: TwitterWidgets }).twttr;
      if (!twttr?.ready) return false;

      twttr.ready((t) => {
        if (cancelled) return;
        t.widgets
          .createTweet(tweetId, box, { theme: 'dark' })
          .then((node) => {
            if (!cancelled && !node) setFailed(true);
          })
          .catch(() => {
            if (!cancelled) setFailed(true);
          });
      });
      return true;
    };

    if (!render()) {
      interval = setInterval(() => {
        attempts += 1;
        if (render()) {
          clearInterval(interval);
        } else if (attempts >= 50) {
          clearInterval(interval);
          setFailed(true);
        }
      }, 100);
    }
    return () => {
      cancelled = true;
      clearInterval(interval);
      box.remove();
    };
  }, [tweetId]);

  return (
    <div className="space-y-2">
      <div ref={ref} className="overflow-hidden rounded-md" />
      {failed && (
        <div className="flex items-center justify-center rounded-md bg-muted aspect-video">
          <span className="text-xs text-muted-foreground">
            Tweet preview unavailable
          </span>
        </div>
      )}
      <a
        href={tweetUrl}
        target="_blank"
        rel="noreferrer"
        className="text-xs text-muted-foreground hover:text-foreground"
      >
        Open on X
      </a>
    </div>
  );
}
