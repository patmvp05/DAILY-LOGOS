import { getChapterText, loadedReadMinutes, readMinutes } from './chapterText';

// Card previews and reading times, derived from the chapter text itself.

export interface ChapterInfo {
  firstVerse: string;
  readTime: number;
}

/** Reading time if the chapter is already loaded; callers fall back to the per-book estimate. */
export const getCachedReadTime = (bookName: string, chapter: number, version: string): number | null =>
  loadedReadMinutes(bookName, chapter, version);

export async function getChapterInfo(bookName: string, chapter: number, version: string): Promise<ChapterInfo> {
  try {
    const ct = await getChapterText(bookName, chapter, version);
    return { firstVerse: ct.verses[0]?.text ?? '', readTime: readMinutes(ct.verses) };
  } catch {
    return { firstVerse: 'Could not load preview.', readTime: 0 };
  }
}
