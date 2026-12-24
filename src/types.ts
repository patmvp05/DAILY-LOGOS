export type Theme = 'light' | 'dark' | 'system';
/** The app's look; each has a light and a dark side (see src/index.css). */
export type Style = 'blue' | 'blackout';

/** Reading position in one part of the plan (Firestore `users/{uid}/progress/{categoryId}`). */
export interface Progress {
  categoryId: string;
  /** Index into the part's `books`. Never shifts: Proverbs stays at Wisdom's index 1. */
  bookIndex: number;
  chapter: number;
  /** +1 on every change; the higher revision wins between devices. */
  revision: number;
  /** Chapter to resume at, for books left partway through, keyed by book name. */
  partialChapters: Partial<Record<string, number>>;
}

export interface Settings {
  startDate: string;
  theme: Theme;
  /** Device-local. */
  bibleVersion: string;
  /** Device-local. */
  style: Style;
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  timestampMillis: number;
  localDate: string;
  /** A plan part's id, or 'devotional'. A daily proverb is logged under 'wisdom'. */
  categoryId: string;
  categoryName: string;
  bookName: string;
  chapter: number;
  readTime?: number;
}

export interface ProverbJournal {
  id: string;
  date: string;
  chapter: number;
  content: string;
  verse?: string;
}

export interface Devotional {
  id: string;
  name: string;
  description: string;
  url: string;
}

export interface SprintHour {
  done: boolean;
  reference?: string;
}

/** A 24-hour sprint: one chapter an hour for a day. Never touches the plan. */
export interface ScriptureSprint {
  date: string;
  hours: Partial<Record<string, SprintHour>>;
}

export interface AppState {
  progress: Progress[];
  settings: Settings;
  history: HistoryEntry[];
  proverbJournals: ProverbJournal[];
  customDevotionals: Devotional[];
  scriptureSprints: ScriptureSprint[];
  /** "categoryId:bookName" */
  completedBooks: Set<string>;
}
