import { CATEGORIES } from '../constants';
import { resolveProgress, toProgress } from '../lib/plan';
import type { AppState, Devotional, HistoryEntry, Progress, ProverbJournal, ScriptureSprint, Settings } from '../types';

export const HISTORY_CAP = 2000;
export const SPRINT_CAP = 12;

/**
 * One edit to the reading plan. The same object is applied to local state and
 * written to Firestore, so the two can never disagree.
 */
export interface PlanChange {
  progress?: Progress;
  addBooks?: string[];
  removeBooks?: string[];
  addHistory?: HistoryEntry[];
  removeHistory?: string[];
}

/** A Firestore listener's latest snapshot of one collection. */
export type CloudSnapshot =
  | { kind: 'settings'; startDate: string; theme: Settings['theme'] }
  | { kind: 'progress'; docs: Progress[] }
  | { kind: 'completedBooks'; keys: string[] }
  | { kind: 'history'; entries: HistoryEntry[] }
  | { kind: 'journals'; journals: ProverbJournal[] }
  | { kind: 'devotionals'; devotionals: Devotional[] }
  | { kind: 'sprints'; sprints: ScriptureSprint[] };

export type AppAction =
  | { type: 'apply'; change: PlanChange }
  | { type: 'cloud'; snapshot: CloudSnapshot }
  | { type: 'settings'; patch: Partial<Settings> }
  | { type: 'devotionals'; devotionals: Devotional[] }
  | { type: 'sprint'; sprint: ScriptureSprint }
  | { type: 'clearSprint'; date: string }
  | { type: 'deleteJournal'; id: string }
  | { type: 'reset'; startDate: string };

export const freshProgress = (): Progress[] => CATEGORIES.map((c) => toProgress(c.id, undefined));

const newestFirst = (entries: HistoryEntry[]) =>
  [...entries].sort((a, b) => b.timestampMillis - a.timestampMillis).slice(0, HISTORY_CAP);

function apply(state: AppState, c: PlanChange): AppState {
  const completed = new Set(state.completedBooks);
  c.addBooks?.forEach((k) => completed.add(k));
  c.removeBooks?.forEach((k) => completed.delete(k));
  const removed = new Set(c.removeHistory);
  const { progress } = c;
  return {
    ...state,
    completedBooks: completed,
    progress: progress ? state.progress.map((p) => (p.categoryId === progress.categoryId ? progress : p)) : state.progress,
    history: newestFirst([...(c.addHistory ?? []), ...state.history.filter((h) => !removed.has(h.id))]),
  };
}

function mergeProgress(local: Progress[], cloud: Progress[]): Progress[] {
  return local.map((p) => {
    const other = cloud.find((c) => c.categoryId === p.categoryId);
    return other ? resolveProgress(p, other) : p;
  });
}

/** Firestore's cache already includes this device's unsent writes, so a snapshot is the truth. */
function fromCloud(state: AppState, s: CloudSnapshot): AppState {
  switch (s.kind) {
    case 'settings':
      return { ...state, settings: { ...state.settings, startDate: s.startDate || state.settings.startDate, theme: s.theme } };
    case 'progress':
      return { ...state, progress: mergeProgress(state.progress, s.docs) };
    case 'completedBooks':
      return { ...state, completedBooks: new Set(s.keys) };
    case 'history':
      return { ...state, history: newestFirst(s.entries) };
    case 'journals':
      return { ...state, proverbJournals: s.journals };
    case 'devotionals':
      return { ...state, customDevotionals: s.devotionals };
    case 'sprints':
      return { ...state, scriptureSprints: [...s.sprints].sort((a, b) => b.date.localeCompare(a.date)).slice(0, SPRINT_CAP) };
  }
}

export function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'apply':
      return apply(state, action.change);
    case 'cloud':
      return fromCloud(state, action.snapshot);
    case 'settings':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case 'devotionals':
      return { ...state, customDevotionals: action.devotionals };
    case 'sprint':
      return { ...state, scriptureSprints: [action.sprint, ...state.scriptureSprints.filter((s) => s.date !== action.sprint.date)].slice(0, SPRINT_CAP) };
    case 'clearSprint':
      return { ...state, scriptureSprints: state.scriptureSprints.filter((s) => s.date !== action.date) };
    case 'deleteJournal':
      return { ...state, proverbJournals: state.proverbJournals.filter((j) => j.id !== action.id) };
    case 'reset':
      return { ...state, progress: freshProgress(), history: [], completedBooks: new Set(), settings: { ...state.settings, startDate: action.startDate } };
  }
}
