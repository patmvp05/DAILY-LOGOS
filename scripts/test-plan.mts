// The reading plan, its numbers, the reducer, and multi-device progress sync.
// Run: npx tsx scripts/test-plan.mts
import {
  advance, back, bookKey, isCategoryComplete, moveTo, progressToSave, readingPosition, resolveProgress, toProgress, upcoming,
} from '../src/lib/plan';
import { computeProgressStats, dayNumber, lastPlanRead, partsReadToday, streak } from '../src/lib/stats';
import { freshProgress, reducer, type PlanChange } from '../src/state/reducer';
import type { AppState, HistoryEntry, Progress } from '../src/types';

let failed = 0;
function ok(name: string, cond: boolean, detail = '') {
  if (!cond) {
    failed++;
    console.error(`✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}
const at = (categoryId: string, bookIndex: number, chapter: number, extra: Partial<Progress> = {}): Progress =>
  ({ ...toProgress(categoryId, { bookIndex, chapter }), ...extra });
const done = (...keys: string[]) => new Set(keys);
const entry = (categoryId: string, bookName: string, chapter: number, localDate: string, t = 0): HistoryEntry => ({
  id: `${categoryId}-${bookName}-${chapter}-${localDate}-${t}`, timestamp: '', timestampMillis: t, localDate,
  categoryId, categoryName: categoryId, bookName, chapter,
});

// ── Stored and synced positions ──────────────────────────────────────
{
  const legacy = toProgress('wisdom', { bookIndex: 1, chapter: 14 });
  ok('a legacy pointer on Proverbs moves to Ecclesiastes 1', legacy.bookIndex === 2 && legacy.chapter === 1);
  const clamped = toProgress('law', { bookIndex: 0, chapter: 99 });
  ok('an out-of-range chapter is clamped', clamped.chapter === 50);
  ok('missing revision and bookmarks get defaults', clamped.revision === 0 && Object.keys(clamped.partialChapters).length === 0);
}

// ── Reading forward ─────────────────────────────────────────────────
{
  const mid = advance(at('law', 0, 10), done());
  ok('a chapter mid-book logs it and moves to the next', mid?.read.chapter === 10 && mid.progress.chapter === 11 && !mid.finished);

  const job = advance(at('wisdom', 0, 42), done('wisdom:Ecclesiastes'));
  ok('finishing Job logs Job 42 once', job?.read.bookName === 'Job' && job.read.chapter === 42);
  ok('finishing Job skips Proverbs and the finished Ecclesiastes: Song of Solomon 1',
    job?.progress.bookIndex === 3 && job.progress.chapter === 1 && job.finished?.nextBookIndex === 3);

  // The "solid blue card" bug: the pointer sat on a finished book.
  const stuck = at('history', 7, 15, { partialChapters: { '2 Chronicles': 4 } });
  const fixed = readingPosition(stuck, done('history:1 Chronicles'));
  ok('a finished current book is never where reading continues', fixed?.bookIndex === 8 && fixed.chapter === 4);
  ok('+ on a finished current book reads the next book at its bookmark',
    advance(stuck, done('history:1 Chronicles'))?.read.bookName === '2 Chronicles');

  const left = moveTo(at('history', 1, 9), 2, done());
  ok('switching away from Judges 9 bookmarks it', left.partialChapters.Judges === 9 && left.bookIndex === 2 && left.chapter === 1);
  const laterBooks = ['1 Samuel', '2 Samuel', '1 Kings', '2 Kings', '1 Chronicles', '2 Chronicles', 'Ezra', 'Nehemiah', 'Esther'];
  const ruth = advance({ ...left, chapter: 4 }, done('history:Joshua', ...laterBooks.map((b) => `history:${b}`)));
  ok('finishing Ruth wraps back to Judges at its bookmark', ruth?.progress.bookIndex === 1 && ruth.progress.chapter === 9);
  ok('the bookmark is used up once resumed', ruth?.progress.partialChapters.Judges === undefined);

  const all = done('wisdom:Job', 'wisdom:Ecclesiastes');
  const last = advance(at('wisdom', 3, 8), all);
  ok('finishing the last book stays on its last chapter', last?.progress.chapter === 8 && last.finished?.nextBookIndex === null);
  ok('a complete part reads nothing', advance(at('wisdom', 3, 8), done(...all, 'wisdom:Song of Solomon')) === null);
  ok('Proverbs never counts toward finishing Wisdom', isCategoryComplete('wisdom', done('wisdom:Job', 'wisdom:Ecclesiastes', 'wisdom:Song of Solomon')));

  ok('minus stays inside the book', back(at('law', 1, 1), done()).chapter === 1 && back(at('law', 1, 5), done()).chapter === 4);
}

// ── Preloading: exactly what seven presses of + would read ───────────
{
  const next = upcoming(at('wisdom', 0, 41), done(), 4).map((r) => `${r.bookName} ${r.chapter}`).join(', ');
  ok('upcoming crosses books and skips Proverbs', next === 'Job 41, Job 42, Ecclesiastes 1, Ecclesiastes 2', next);
  ok('a finished part preloads nothing', upcoming(at('wisdom', 3, 8), done('wisdom:Job', 'wisdom:Ecclesiastes', 'wisdom:Song of Solomon'), 7).length === 0);
}

// ── Between devices ─────────────────────────────────────────────────
{
  const behind = at('law', 0, 3, { revision: 9 });
  const ahead = at('law', 1, 1, { revision: 8 });
  ok('the higher revision wins even when it is behind (an Undo on another device holds)', resolveProgress(ahead, behind) === behind);
  ok('a tie goes to the further position', resolveProgress(at('law', 0, 3, { revision: 2 }), at('law', 0, 5, { revision: 2 })).chapter === 5);
  // A stale bookmark for a finished book must not come back from another device.
  const stale = at('history', 6, 3, { revision: 90, partialChapters: { '1 Chronicles': 15 } });
  const fresh = at('history', 8, 4, { revision: 130 });
  ok('the winner keeps its own bookmarks', Object.keys(resolveProgress(stale, fresh).partialChapters).length === 0);
  ok('nothing is re-saved when the cloud is newer', progressToSave([stale], [fresh]).length === 0);
  ok('a position the cloud lacks is saved', progressToSave([fresh], [stale]).length === 1);
}

// ── Dashboard numbers ───────────────────────────────────────────────
{
  const completed = done('law:Genesis', 'history:Joshua', 'gospels:Matthew', 'wisdom:Job', 'wisdom:Ecclesiastes',
    'wisdom:Song of Solomon', 'wisdom:Proverbs');
  const progress = [
    at('law', 1, 11), at('history', 2, 3, { partialChapters: { Judges: 8 } }), at('gospels', 1, 5), at('wisdom', 3, 8),
    at('epistles', 0, 9), at('prophecy', 0, 15), at('psalms', 0, 41),
  ];
  const s = computeProgressStats(progress, completed);
  ok('whole plan: 249 of 1,158 chapters, 21.5%', s.totalRead === 249 && s.totalChaptersCount === 1158 && s.overallProgress === 21.5,
    `${s.totalRead}/${s.totalChaptersCount} ${s.overallProgress}`);
  ok('a bookmark counts its read chapters (History 33)', s.catProgress.history.chaptersRead === 33);
  ok('Wisdom done ignores Proverbs (62 of 62)', s.catProgress.wisdom.chaptersRead === 62 && s.catProgress.wisdom.pct === 100);

  const today = '2026-10-28';
  const history = [
    entry('wisdom', 'Proverbs', 28, today, 5), entry('devotional', 'Insight', 0, today, 4), entry('law', 'Exodus', 10, today, 3),
    entry('gospels', 'Mark', 4, '2026-10-27', 2), entry('law', 'Exodus', 9, '2026-10-26', 1),
  ];
  const parts = partsReadToday(history, completed, today);
  ok('a part with a chapter read today counts', parts.has('law') && !parts.has('gospels'));
  ok('the daily proverb is not Wisdom when Wisdom is finished', !parts.has('wisdom'));
  ok('the daily proverb counts for an unfinished Wisdom', partsReadToday(history, done(), today).has('wisdom'));
  ok('streak counts consecutive reading days', streak(history, today) === 3, String(streak(history, today)));
  ok('streak survives until the day is over', streak(history, '2026-10-29') === 3);
  ok('streak breaks after a missed day', streak(history, '2026-10-30') === 0);
  ok('day number counts the start as day 1', dayNumber('2026-10-01T12:00:00', today) === 28);
  ok('Resume Reading is the latest plan chapter, not the proverb', lastPlanRead(history, completed)?.bookName === 'Exodus');
}

// ── Reducer ─────────────────────────────────────────────────────────
const base: AppState = {
  progress: freshProgress(), history: [], proverbJournals: [], customDevotionals: [], scriptureSprints: [],
  completedBooks: done(), settings: { startDate: '2026-01-01', theme: 'system', bibleVersion: 'web', typography: 'default' },
};
{
  const h1 = entry('law', 'Genesis', 1, '2026-01-01', 1);
  const h2 = entry('law', 'Genesis', 2, '2026-01-01', 2);
  let s = reducer(base, { type: 'apply', change: { addHistory: [h1], addBooks: ['law:Genesis'] } });
  s = reducer(s, { type: 'apply', change: { addHistory: [h2], removeBooks: ['law:Genesis'], removeHistory: [h1.id] } });
  ok('apply adds and removes history and finished books', s.history.length === 1 && s.history[0] === h2 && s.completedBooks.size === 0);
  s = reducer(s, { type: 'cloud', snapshot: { kind: 'settings', startDate: '', theme: 'dark' } });
  ok('an empty cloud start date never erases the local one', s.settings.startDate === '2026-01-01' && s.settings.theme === 'dark');
  s = reducer(s, { type: 'cloud', snapshot: { kind: 'history', entries: [h1, h2] } });
  ok('a history snapshot replaces history, newest first', s.history[0] === h2 && s.history.length === 2);
}

// ── Simulated devices sharing one Firestore ─────────────────────────
// Firestore: last write wins per document. Each device applies its own change
// at once; online, it writes; every snapshot merges by revision and saves the
// positions the cloud lacks (exactly what src/lib/cloud.ts does).
{
  interface Device { state: AppState; online: boolean; queue: PlanChange[] }
  let cloud = new Map<string, Progress>();
  const write = (c: PlanChange) => { if (c.progress) cloud = new Map(cloud).set(c.progress.categoryId, c.progress); };
  const sync = (d: Device) => {
    d.queue.splice(0).forEach(write);
    const docs = [...cloud.values()];
    const before = d.state.progress;
    d.state = reducer(d.state, { type: 'cloud', snapshot: { kind: 'progress', docs } });
    progressToSave(before, docs).forEach((progress) => { write({ progress }); });
  };
  const read = (d: Device, categoryId: string) => {
    const prog = d.state.progress.find((p) => p.categoryId === categoryId) ?? toProgress(categoryId, undefined);
    const step = advance(prog, d.state.completedBooks);
    if (!step) return;
    const change: PlanChange = { progress: { ...step.progress, revision: prog.revision + 1 } };
    d.state = reducer(d.state, { type: 'apply', change });
    if (d.online) write(change); else d.queue.push(change);
  };
  const settle = (devices: Device[]) => {
    for (let i = 0; i < 4; i++) devices.forEach((d) => { d.online = true; sync(d); });
  };

  const phone: Device = { state: base, online: true, queue: [] };
  const ipad: Device = { state: base, online: false, queue: [] };
  for (let i = 0; i < 20; i++) { read(phone, 'law'); sync(phone); }
  read(ipad, 'law'); // offline, from the old position
  settle([ipad, phone]);
  const final = (d: Device) => d.state.progress.find((p) => p.categoryId === 'law');
  ok('a stale offline read never undoes 20 chapters read on another device', final(phone)?.chapter === 21 && final(ipad)?.chapter === 21,
    `${final(phone)?.chapter} ${final(ipad)?.chapter}`);

  // Random interleavings: everyone converges on the cloud's copy.
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 200; run++) {
    cloud = new Map();
    const devices: Device[] = [0, 1, 2].map(() => ({ state: base, online: true, queue: [] }));
    for (let step = 0; step < 40; step++) {
      const d = devices[Math.floor(rand() * 3)];
      const r = rand();
      if (r < 0.15) d.online = !d.online;
      else if (r < 0.8) read(d, rand() < 0.5 ? 'law' : 'gospels');
      else if (d.online) sync(d);
    }
    settle(devices);
    const key = (d: Device) => JSON.stringify(d.state.progress.map((p) => [p.bookIndex, p.chapter, p.revision]));
    if (!devices.every((d) => key(d) === key(devices[0]))) { ok(`run ${run} converges`, false); break; }
  }
}

ok('bookKey', bookKey('law', 'Genesis') === 'law:Genesis');
if (failed) process.exit(1);
console.log('Plan, numbers, reducer and sync: all green.');
