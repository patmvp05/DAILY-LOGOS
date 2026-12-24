import { CATEGORIES_BY_ID, type Category } from '../constants';
import type { Progress } from '../types';

// The reading plan as pure functions. A part's position moves forward one
// chapter at a time; finished and daily-only books are skipped.

export const bookKey = (categoryId: string, bookName: string) => `${categoryId}:${bookName}`;

/** Wisdom: its daily-only book is Proverbs, read every day as the daily proverb. */
export const DAILY_PROVERB_PART_ID = 'wisdom';

function category(id: string): Category {
  const cat = CATEGORIES_BY_ID.get(id);
  if (!cat) throw new Error(`Unknown part ${id}`);
  return cat;
}

function isOpen(cat: Category, i: number, done: ReadonlySet<string>): boolean {
  const book = cat.books[i];
  return !book.dailyOnly && !done.has(bookKey(cat.id, book.name));
}

/** First open book after `after`, wrapping to the start of the part. */
export function nextUnread(categoryId: string, after: number, done: ReadonlySet<string>): number | null {
  const cat = category(categoryId);
  const n = cat.books.length;
  for (let k = 1; k <= n; k++) {
    const i = (after + k) % n;
    if (isOpen(cat, i, done)) return i;
  }
  return null;
}

export function isCategoryComplete(categoryId: string, done: ReadonlySet<string>): boolean {
  return nextUnread(categoryId, 0, done) === null;
}

function clampChapter(cat: Category, bookIndex: number, chapter: number): number {
  return Math.min(Math.max(1, Math.floor(chapter)), cat.books[bookIndex].chapters);
}

/** A stored or synced progress doc, whatever app version wrote it. */
export function toProgress(categoryId: string, raw: Partial<Progress> | undefined): Progress {
  const cat = category(categoryId);
  let bookIndex = Math.min(Math.max(0, raw?.bookIndex ?? 0), cat.books.length - 1);
  let chapter = raw?.chapter ?? 1;
  if (cat.books[bookIndex].dailyOnly) {
    bookIndex = nextUnread(categoryId, bookIndex, new Set()) ?? 0;
    chapter = 1;
  }
  return {
    categoryId,
    bookIndex,
    chapter: clampChapter(cat, bookIndex, chapter),
    revision: raw?.revision ?? 0,
    partialChapters: { ...raw?.partialChapters },
  };
}

/** Switch to another book, saving the chapter reached in the one being left. */
export function moveTo(prog: Progress, target: number, done: ReadonlySet<string>): Progress {
  const cat = category(prog.categoryId);
  const leaving = cat.books[prog.bookIndex].name;
  const targetName = cat.books[target].name;
  const kept = Object.entries(prog.partialChapters).filter(([book]) => book !== leaving && book !== targetName);
  if (isOpen(cat, prog.bookIndex, done) && prog.chapter > 1) kept.push([leaving, prog.chapter]);
  const chapter = clampChapter(cat, target, prog.partialChapters[targetName] ?? 1);
  return { ...prog, bookIndex: target, chapter, partialChapters: Object.fromEntries(kept) };
}

/** Where the next chapter is read: the current book, or the next open one. */
export function readingPosition(prog: Progress, done: ReadonlySet<string>): Progress | null {
  if (isOpen(category(prog.categoryId), prog.bookIndex, done)) return prog;
  const next = nextUnread(prog.categoryId, prog.bookIndex, done);
  return next === null ? null : moveTo(prog, next, done);
}

export interface Step {
  progress: Progress;
  read: { bookName: string; chapter: number };
  /** Set when this chapter finished its book. */
  finished?: { bookIndex: number; bookName: string; nextBookIndex: number | null };
}

/** Read one chapter: the position after it, and the book it finished, if any. */
export function advance(prog: Progress, done: ReadonlySet<string>): Step | null {
  const at = readingPosition(prog, done);
  if (!at) return null;
  const book = category(at.categoryId).books[at.bookIndex];
  const read = { bookName: book.name, chapter: at.chapter };
  if (at.chapter < book.chapters) return { progress: { ...at, chapter: at.chapter + 1 }, read };
  const after = new Set(done).add(bookKey(at.categoryId, book.name));
  const next = nextUnread(at.categoryId, at.bookIndex, after);
  return {
    progress: next === null ? at : moveTo(at, next, after),
    read,
    finished: { bookIndex: at.bookIndex, bookName: book.name, nextBookIndex: next },
  };
}

/** The next `n` chapters, exactly as `n` presses of + would read them. */
export function upcoming(prog: Progress, done: ReadonlySet<string>, n: number): Step['read'][] {
  const out: Step['read'][] = [];
  let pos = prog;
  let finished = done;
  for (let i = 0; i < n; i++) {
    const step = advance(pos, finished);
    if (!step) break;
    out.push(step.read);
    pos = step.progress;
    if (step.finished) finished = new Set(finished).add(bookKey(pos.categoryId, step.finished.bookName));
  }
  return out;
}

/** The minus button: back one chapter, never out of the current book. */
export function back(prog: Progress, done: ReadonlySet<string>): Progress {
  if (!isOpen(category(prog.categoryId), prog.bookIndex, done)) return prog;
  return { ...prog, chapter: Math.max(1, prog.chapter - 1) };
}

/** Between two copies of one part's position: the higher revision, else the further position. */
export function resolveProgress(local: Progress, cloud: Progress): Progress {
  const cloudWins = local.revision === cloud.revision
    ? cloud.bookIndex * 1000 + cloud.chapter > local.bookIndex * 1000 + local.chapter
    : cloud.revision > local.revision;
  return cloudWins ? cloud : local;
}

const sameProgress = (a: Progress, b: Progress) =>
  a.bookIndex === b.bookIndex && a.chapter === b.chapter && a.revision === b.revision &&
  JSON.stringify(Object.entries(a.partialChapters).sort()) === JSON.stringify(Object.entries(b.partialChapters).sort());

/** Local positions that beat the cloud's copy never reached it (e.g. made offline): save them. */
export function progressToSave(local: Progress[], cloud: Progress[]): Progress[] {
  return local.filter((p) => {
    const other = cloud.find((c) => c.categoryId === p.categoryId);
    return !other || !sameProgress(resolveProgress(p, other), other);
  });
}

/** "Resume at chapter 9" (book choosers) for a book left partway, else its length. */
export const openNote = (chapters: number, resumeAt: number | undefined) =>
  resumeAt && resumeAt > 1 ? `Resume at chapter ${resumeAt}` : `${chapters} chapters`;
