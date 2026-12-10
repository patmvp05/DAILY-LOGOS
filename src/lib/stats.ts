import { differenceInCalendarDays, format, parseISO, subDays } from 'date-fns';
import { CATEGORIES, CATEGORIES_BY_ID, type Category } from '../constants';
import type { HistoryEntry, Progress } from '../types';
import { bookKey, DAILY_PROVERB_PART_ID, isCategoryComplete, toProgress } from './plan';

// Numbers the dashboard shows, derived from progress and history.

/** Parts with a chapter read today (the daily proverb counts for Wisdom), finished parts excluded. */
export function partsReadToday(history: HistoryEntry[], done: ReadonlySet<string>, today: string): Set<string> {
  const parts = history
    .filter((h) => h.localDate === today)
    .map((h) => (h.bookName === 'Proverbs' ? DAILY_PROVERB_PART_ID : h.categoryId));
  return new Set(parts.filter((id) => CATEGORIES_BY_ID.has(id) && !isCategoryComplete(id, done)));
}

export interface PartStats {
  chaptersRead: number;
  totalChapters: number;
  pct: number;
}

function chaptersRead(cat: Category, prog: Progress, done: ReadonlySet<string>): number {
  return cat.books.reduce((sum, book, i) => {
    if (book.dailyOnly) return sum;
    if (done.has(bookKey(cat.id, book.name))) return sum + book.chapters;
    const reached = i === prog.bookIndex ? prog.chapter : (prog.partialChapters[book.name] ?? 1);
    return sum + Math.min(book.chapters, reached - 1);
  }, 0);
}

const pct = (part: number, whole: number) => Math.round((part / whole) * 1000) / 10;

export function computeProgressStats(progress: Progress[], done: ReadonlySet<string>) {
  const catProgress: Record<string, PartStats> = {};
  let totalRead = 0;
  let totalChaptersCount = 0;
  for (const cat of CATEGORIES) {
    const prog = progress.find((p) => p.categoryId === cat.id) ?? toProgress(cat.id, undefined);
    const total = cat.books.reduce((sum, b) => sum + (b.dailyOnly ? 0 : b.chapters), 0);
    const read = chaptersRead(cat, prog, done);
    catProgress[cat.id] = { chaptersRead: read, totalChapters: total, pct: pct(read, total) };
    totalRead += read;
    totalChaptersCount += total;
  }
  return { catProgress, totalRead, totalChaptersCount, overallProgress: pct(totalRead, totalChaptersCount) };
}

/** The latest plan chapter read in a part that still has reading left: the Resume Reading card. */
export function lastPlanRead(history: HistoryEntry[], done: ReadonlySet<string>): HistoryEntry | undefined {
  return history.find((h) =>
    CATEGORIES_BY_ID.has(h.categoryId) && h.bookName !== 'Proverbs' && !isCategoryComplete(h.categoryId, done));
}

/** Consecutive days with any Bible reading (devotionals don't count), alive through yesterday. */
export function streak(history: HistoryEntry[], today: string): number {
  const days = new Set(history.filter((h) => h.categoryId !== 'devotional').map((h) => h.localDate));
  let day = parseISO(today);
  if (!days.has(today)) day = subDays(day, 1);
  let n = 0;
  while (days.has(format(day, 'yyyy-MM-dd'))) {
    n++;
    day = subDays(day, 1);
  }
  return n;
}

/** Day N of the plan, counting the start date as day 1. */
export function dayNumber(startDate: string, today: string): number {
  return startDate ? differenceInCalendarDays(parseISO(today), parseISO(startDate)) + 1 : 0;
}

/** "7:42 PM", "yesterday at 7:42 PM" or "Dec 3 at 7:42 PM". */
export function formatLastRead(iso: string, today: string): string {
  const d = new Date(iso);
  const time = format(d, 'h:mm a');
  const day = format(d, 'yyyy-MM-dd');
  if (day === today) return time;
  if (day === format(subDays(parseISO(today), 1), 'yyyy-MM-dd')) return `yesterday at ${time}`;
  return `${format(d, 'MMM d')} at ${time}`;
}
