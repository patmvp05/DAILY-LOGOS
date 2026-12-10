import { useSyncExternalStore } from 'react';
import { format } from 'date-fns';
import { BOOK_READ_MINUTES, CATEGORIES_BY_ID, DEFAULT_BOOK_MINUTES } from '../constants';
import { getCachedReadTime } from '../lib/bibleCache';
import * as cloud from '../lib/cloud';
import { advance, back, bookKey, DAILY_PROVERB_PART_ID, moveTo, nextUnread } from '../lib/plan';
import { loadState, saveState } from '../lib/storage';
import type { AppState, Devotional, HistoryEntry, Progress, ScriptureSprint, Settings, SprintHour } from '../types';
import { reducer, type AppAction, type PlanChange } from './reducer';
import { openOverlay, type Overlay } from './ui';

// The app's state, outside React so every action sees the latest copy even
// between renders. Components read it with useAppState().

let state: AppState = loadState();
let uid: string | null = null;
const listeners = new Set<() => void>();

export function send(action: AppAction): void {
  state = reducer(state, action);
  saveState(state);
  listeners.forEach((l) => { l(); });
}

export const getState = (): AppState => state;
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};
export const useAppState = (): AppState => useSyncExternalStore(subscribe, getState);

/** Signed-in user, or null: signed out, changes stay on this device. */
export const setUser = (id: string | null) => { uid = id; };

function commit(change: PlanChange): void {
  send({ type: 'apply', change });
  if (uid) void cloud.writeChange(uid, change);
}

function progressOf(categoryId: string): Progress {
  const p = state.progress.find((x) => x.categoryId === categoryId);
  if (!p) throw new Error(`No progress for ${categoryId}`);
  return p;
}

const bump = (next: Progress, prev: Progress): Progress => ({ ...next, revision: prev.revision + 1 });

function historyEntry(categoryId: string, categoryName: string, bookName: string, chapter: number): HistoryEntry {
  const now = new Date();
  return {
    id: `${now.getTime()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: now.toISOString(),
    timestampMillis: now.getTime(),
    localDate: format(now, 'yyyy-MM-dd'),
    categoryId,
    categoryName,
    bookName,
    chapter,
    readTime: getCachedReadTime(bookName, chapter, state.settings.bibleVersion) ?? BOOK_READ_MINUTES[bookName] ?? DEFAULT_BOOK_MINUTES,
  };
}

/** Log the next chapter of a part. Finishing a book opens the Book Finished sheet. */
export function readNext(categoryId: string): void {
  const prog = progressOf(categoryId);
  const step = advance(prog, state.completedBooks);
  if (!step) return;
  const name = CATEGORIES_BY_ID.get(categoryId)?.name ?? categoryId;
  const entry = historyEntry(categoryId, name, step.read.bookName, step.read.chapter);
  const { finished } = step;
  commit({
    progress: bump(step.progress, prog),
    addHistory: [entry],
    addBooks: finished ? [bookKey(categoryId, finished.bookName)] : [],
  });
  if (finished) {
    openOverlay({ kind: 'bookFinished', categoryId, bookIndex: finished.bookIndex, nextBookIndex: finished.nextBookIndex, historyId: entry.id });
  }
}

export function stepBack(categoryId: string): void {
  const prog = progressOf(categoryId);
  const next = back(prog, state.completedBooks);
  if (next !== prog) commit({ progress: bump(next, prog) });
}

export function jumpToBook(categoryId: string, bookIndex: number): void {
  const prog = progressOf(categoryId);
  const book = CATEGORIES_BY_ID.get(categoryId)?.books[bookIndex];
  if (!book || book.dailyOnly || bookIndex === prog.bookIndex || state.completedBooks.has(bookKey(categoryId, book.name))) return;
  commit({ progress: bump(moveTo(prog, bookIndex, state.completedBooks), prog) });
}

/** "I'm not done": back to the last chapter of the book just finished. */
export function undoFinish(o: Extract<Overlay, { kind: 'bookFinished' }>): void {
  const prog = progressOf(o.categoryId);
  const book = CATEGORIES_BY_ID.get(o.categoryId)?.books[o.bookIndex];
  if (!book) return;
  const key = bookKey(o.categoryId, book.name);
  const done = new Set(state.completedBooks);
  done.delete(key);
  const moved = moveTo(prog, o.bookIndex, done);
  commit({ progress: bump({ ...moved, chapter: book.chapters }, prog), removeBooks: [key], removeHistory: [o.historyId] });
}

/** Full Plan: mark a book finished or unread. Finishing the current book moves on. */
export function toggleBook(categoryId: string, bookName: string): void {
  const key = bookKey(categoryId, bookName);
  if (state.completedBooks.has(key)) {
    commit({ removeBooks: [key] });
    return;
  }
  const prog = progressOf(categoryId);
  const done = new Set(state.completedBooks).add(key);
  const isCurrent = CATEGORIES_BY_ID.get(categoryId)?.books[prog.bookIndex]?.name === bookName;
  const next = isCurrent ? nextUnread(categoryId, prog.bookIndex, done) : null;
  commit({ addBooks: [key], progress: next === null ? undefined : bump(moveTo(prog, next, done), prog) });
}

const readToday = (match: (h: HistoryEntry) => boolean) =>
  state.history.some((h) => h.localDate === format(new Date(), 'yyyy-MM-dd') && match(h));

/** The daily proverb: logged once a day under Wisdom; never moves the plan. */
export function logProverb(chapter: number): void {
  if (readToday((h) => h.bookName === 'Proverbs' && h.chapter === chapter)) return;
  commit({ addHistory: [historyEntry(DAILY_PROVERB_PART_ID, 'Daily Proverb', 'Proverbs', chapter)] });
}

/** A devotional read: counts toward the streak, not the plan. */
export function logDevotional(name: string): void {
  if (readToday((h) => h.categoryId === 'devotional' && h.bookName === name)) return;
  const entry = historyEntry('devotional', 'Devotional', name, 0);
  commit({ addHistory: [{ ...entry, readTime: undefined }] });
}

/** Theme and start date sync; the Bible version and typography stay on this device. */
export function updateSettings(patch: Partial<Settings>): void {
  send({ type: 'settings', patch });
  const synced = patch.theme !== undefined || patch.startDate !== undefined;
  if (uid && synced) void cloud.writeSettings(uid, state.settings);
}

export function addDevotional(d: Devotional): void {
  send({ type: 'devotionals', devotionals: [...state.customDevotionals, d] });
  if (uid) void cloud.writeDevotionals(uid, [d]);
}

export function removeDevotional(id: string): void {
  send({ type: 'devotionals', devotionals: state.customDevotionals.filter((d) => d.id !== id) });
  if (uid) void cloud.deleteDevotional(uid, id);
}

export function setSprintHour(date: string, hour: number, patch: Partial<SprintHour>): void {
  const sprint: ScriptureSprint = state.scriptureSprints.find((s) => s.date === date) ?? { date, hours: {} };
  const slot: SprintHour = { done: false, ...sprint.hours[hour], ...patch };
  send({ type: 'sprint', sprint: { date, hours: { ...sprint.hours, [hour]: slot } } });
  if (uid) void cloud.writeSprintHour(uid, date, hour, slot);
}

export function clearSprint(date: string): void {
  send({ type: 'clearSprint', date });
  if (uid) void cloud.deleteSprint(uid, date);
}

export function deleteJournal(id: string): void {
  send({ type: 'deleteJournal', id });
  if (uid) void cloud.deleteJournal(uid, id);
}

/** Restart the plan today. Journals and devotionals are kept. */
export function resetPlan(): void {
  const startDate = new Date().toISOString();
  send({ type: 'reset', startDate });
  if (uid) void cloud.resetPlan(uid, startDate, state.settings.theme);
}
