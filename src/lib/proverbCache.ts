import { addDays, subDays } from 'date-fns';
import { getChapterText, refetchChapterText, type ChapterVerse } from './chapterText';
import type { ChapterCheck } from './chapterCheck';

// The daily proverb (Proverbs {day of month}), through getChapterText so it
// always matches the reader.

export interface ProverbResponse {
  reference: string;
  verses: ChapterVerse[];
  translation_id: string;
  translation_name: string;
  check?: ChapterCheck;
}

export async function getProverb(chapter: number, version: string): Promise<ProverbResponse> {
  const ct = await getChapterText('Proverbs', chapter, version);
  return { reference: ct.reference, verses: ct.verses, translation_id: ct.translationId, translation_name: ct.translationName, check: ct._check };
}

export async function refetchProverb(chapter: number, version: string): Promise<ProverbResponse> {
  await refetchChapterText('Proverbs', chapter, version);
  return getProverb(chapter, version);
}

/** Yesterday's, today's and tomorrow's proverb (real calendar days: the 1st follows the 30th). */
export async function prefetchProverbs(version: string): Promise<void> {
  const now = new Date();
  for (const day of new Set([subDays(now, 1), now, addDays(now, 1)].map((d) => d.getDate()))) {
    await getProverb(day, version).catch(() => undefined);
  }
}
