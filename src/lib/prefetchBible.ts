import type { Progress } from '../types';
import { getChapterText } from './chapterText';
import { upcoming } from './plan';

export const CHAPTERS_AHEAD = 7;

/**
 * Load the next chapters of every part, so the reader opens instantly and
 * works offline. Each load runs the completeness check, so this is also the
 * daily check of exactly the chapters about to be read.
 */
export async function prefetchBibleChapters(progress: Progress[], done: ReadonlySet<string>, version: string): Promise<void> {
  for (const { bookName, chapter } of progress.flatMap((p) => upcoming(p, done, CHAPTERS_AHEAD))) {
    await getChapterText(bookName, chapter, version).catch(() => undefined);
  }
}
