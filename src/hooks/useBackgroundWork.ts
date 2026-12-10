import { useEffect } from 'react';
import { purgeOldCaches } from '../lib/chapterText';
import { prefetchDevotionals } from '../lib/devotionalContent';
import { prefetchBibleChapters } from '../lib/prefetchBible';
import { prefetchProverbs } from '../lib/proverbCache';
import type { AppState } from '../types';

/** Run `work` now (when online) and every time the connection comes back. */
function useWhenOnline(work: () => void, deps: unknown[], delayMs = 0): void {
  useEffect(() => {
    const run = () => { if (navigator.onLine) work(); };
    const timer = setTimeout(run, delayMs);
    window.addEventListener('online', run);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', run);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- deps are the caller's
  }, deps);
}

/** Preload what the next readings need so they open instantly and work offline. */
export function useBackgroundWork(state: AppState): void {
  const { progress, completedBooks, settings: { bibleVersion } } = state;
  useWhenOnline(() => { void prefetchProverbs(bibleVersion); }, [bibleVersion]);
  useWhenOnline(() => { void prefetchDevotionals(); }, []);
  useWhenOnline(() => { void prefetchBibleChapters(progress, completedBooks, bibleVersion); }, [progress, completedBooks, bibleVersion], 2000);
  useEffect(() => {
    const timer = setTimeout(() => { purgeOldCaches().catch(() => undefined); }, 4000);
    return () => { clearTimeout(timer); };
  }, []);
}
