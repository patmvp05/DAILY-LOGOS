import { CATEGORIES, DEFAULT_BIBLE_VERSION } from '../constants';
import type { AppState, Devotional, Progress, Settings } from '../types';
import { toProgress } from './plan';

// The whole state lives in one localStorage entry, written on every change, so
// the first paint after a launch always has the latest position. Signed in,
// Firestore's snapshots then take over.
const STORAGE_KEY = 'seven_seals_bible_progress';

export const DEFAULT_DEVOTIONALS: Devotional[] = [
  { id: 'insight', name: 'Insight for Living', url: 'https://insight.org/resources/daily-devotional', description: "Chuck Swindoll's daily Bible study" },
  { id: 'utmost', name: 'My Utmost for His Highest', url: 'https://utmost.org/', description: "Oswald Chambers' classic daily meditation" },
  { id: 'spurgeon', name: 'Morning and Evening', url: 'https://www.spurgeon.org/resource-library/morning-and-evening/', description: "Charles Spurgeon's daily readings" },
  { id: 'streams', name: 'Streams in the Desert', url: 'https://www.crosswalk.com/devotionals/streams-in-the-desert/', description: "L.B. Cowman's encouraging daily devotions" },
  { id: 'daily-bread', name: 'Our Daily Bread', url: 'https://odb.org/', description: 'Encouraging stories and biblical reflections' },
];

export const toTheme = (t: unknown): Settings['theme'] => (t === 'light' || t === 'dark' ? t : 'system');

type Stored = Partial<Omit<AppState, 'completedBooks' | 'progress' | 'settings'>> & {
  progress?: Partial<Progress>[];
  completedBooks?: string[];
  settings?: Partial<Settings>;
};

function parse(json: string | null): Stored {
  try {
    return json ? (JSON.parse(json) as Stored) : {};
  } catch {
    return {};
  }
}

const toSettings = (s: Partial<Settings>): Settings => ({
  startDate: s.startDate ?? '',
  theme: toTheme(s.theme),
  bibleVersion: s.bibleVersion ?? DEFAULT_BIBLE_VERSION,
  typography: s.typography === 'editorial' ? 'editorial' : 'default',
});

export function loadState(): AppState {
  const s = parse(localStorage.getItem(STORAGE_KEY));
  return {
    progress: CATEGORIES.map((c) => toProgress(c.id, s.progress?.find((p) => p.categoryId === c.id))),
    settings: toSettings(s.settings ?? {}),
    history: s.history ?? [],
    proverbJournals: s.proverbJournals ?? [],
    customDevotionals: s.customDevotionals ?? DEFAULT_DEVOTIONALS,
    scriptureSprints: s.scriptureSprints ?? [],
    completedBooks: new Set(s.completedBooks),
  };
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, completedBooks: [...state.completedBooks] }));
  } catch (e) {
    console.warn('Saving state failed:', e);
  }
}
