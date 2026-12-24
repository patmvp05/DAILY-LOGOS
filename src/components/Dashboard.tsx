import { useEffect, useState } from 'react';
import { Check, ChevronRight, LogIn, Minus, Plus } from 'lucide-react';
import { CATEGORIES, type Category } from '../constants';
import { login, useAuth } from '../hooks/useAuth';
import { useToday } from '../hooks/useToday';
import { getChapterInfo } from '../lib/bibleCache';
import { isCategoryComplete, readingPosition } from '../lib/plan';
import { computeProgressStats, partsReadToday } from '../lib/stats';
import { readNext, stepBack, useAppState } from '../state/store';
import { openOverlay } from '../state/ui';
import type { AppState, Progress } from '../types';
import { BigTitle } from './BigTitle';
import { DevotionalsCard, FinishedParts, ProverbCard, ResumeCard, TodayCard } from './DashboardCards';

// Phone: one column ordered with `order-*` (proverb, Today, Resume, parts,
// finished parts, devotionals); the two column wrappers are `display: contents`
// below lg. Desktop: proverb, Today, Resume and devotionals left, parts right.

type ChapterInfo = Awaited<ReturnType<typeof getChapterInfo>>;

/** First verse and reading time of a chapter, once loaded. */
function useChapterInfo(bookName: string, chapter: number, version: string): ChapterInfo | null {
  const key = `${version}|${bookName}|${chapter}`;
  const [loaded, setLoaded] = useState<{ key: string; info: ChapterInfo } | null>(null);
  useEffect(() => {
    let live = true;
    getChapterInfo(bookName, chapter, version).then(
      (info) => { if (live) setLoaded({ key, info }); },
      (e: unknown) => { console.error('Chapter preview failed', e); },
    );
    return () => { live = false; };
  }, [key, bookName, chapter, version]);
  return loaded?.key === key ? loaded.info : null;
}

/** `next`: the first part still to read. `read` says what was read ("Luke 4", or the daily proverb for Wisdom). */
type PartStatus = { kind: 'next' } | { kind: 'toRead' } | { kind: 'read'; what: string };

interface Part {
  cat: Category;
  prog: Progress;
  /** Where + reads next: never a finished book, whatever the stored pointer says. */
  pos: Progress;
  pct: number;
  status: PartStatus;
}

const SURFACE: Record<PartStatus['kind'], string> = { next: 'sf-hot', toRead: '', read: 'sf-done' };

function PartControls({ part }: { part: Part }) {
  const { cat, prog, pos, pct } = part;
  return (
    <div className="flex items-center gap-2.5 mt-4">
      <button type="button" onClick={() => { stepBack(cat.id); }} disabled={pos !== prog || pos.chapter <= 1} title="Go back one chapter" aria-label={`${cat.name}: back one chapter`}
        className="btn btn-minus btn-round w-12 h-12 min-h-0">
        <Minus size={20} strokeWidth={2.8} />
      </button>
      <button type="button" onClick={() => { readNext(cat.id); }} title="Advance chapter" aria-label={`${cat.name}: mark chapter read`}
        className="btn btn-plus btn-round w-14 h-14">
        <Plus size={26} strokeWidth={3} />
      </button>
      <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${cat.name} reading progress`}
        className="flex-1 min-w-0 h-3 ml-1.5 rounded-full overflow-hidden bg-[var(--s-track)]">
        <div className="h-full rounded-full transition-[width] duration-500 ease-out bg-[var(--s-fill)]" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[16px] font-extrabold tabular-nums">{Math.round(pct)}%</span>
    </div>
  );
}

function PartCard({ part }: { part: Part }) {
  const { cat, pos, status } = part;
  const book = cat.books[pos.bookIndex];
  const info = useChapterInfo(book.name, pos.chapter, useAppState().settings.bibleVersion);
  return (
    <article data-testid={`category-card-${cat.id}`} className={`sf ${SURFACE[status.kind]} px-5 pt-2 pb-4`}>
      <div className="flex justify-between items-center">
        <span className="text-[15px] font-bold sf-mut">{cat.name}{info && `, ${info.readTime} min`}</span>
        <button type="button" onClick={() => { openOverlay({ kind: 'bookPicker', categoryId: cat.id }); }} title="Switch book" aria-label={`${cat.name}: switch book`}
          className="w-11 h-11 -mr-3 flex items-center justify-center">
          <ChevronRight size={22} strokeWidth={2.8} />
        </button>
      </div>
      <button type="button" onClick={() => { openOverlay({ kind: 'reader', categoryId: cat.id }); }} aria-label={`Read ${book.name} ${pos.chapter}`} className="block w-full text-left">
        <BigTitle name={book.name} number={pos.chapter} />
        <span className="flex items-center h-7 mt-3 min-w-0">
          {status.kind === 'read' ? (
            <span className="inline-flex items-center gap-1 h-7 pl-2 pr-3 rounded-full bg-brand text-on-brand text-[14px] font-bold truncate">
              <Check size={16} strokeWidth={3.4} /> {status.what} read
            </span>
          ) : <span className="text-[15px] font-medium sf-mut truncate">{info?.firstVerse}</span>}
        </span>
      </button>
      <PartControls part={part} />
    </article>
  );
}

function SignInCard() {
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  if (auth.kind !== 'signedOut') return null;
  const signIn = (redirect: boolean) => {
    setBusy(true);
    void login(redirect).finally(() => { setBusy(false); });
  };
  return (
    <div className="sf sf-line p-5 flex flex-col items-start">
      <h2 className="display d-section">Keep your place everywhere</h2>
      <p className="text-[16px] font-medium sf-mut mt-2 mb-5">Sign in to pick up where you left off on your phone, iPad or computer.</p>
      <button type="button" onClick={() => { signIn(false); }} disabled={busy} className="btn btn-plus w-full mt-auto">
        <LogIn size={18} /> {busy ? 'Connecting…' : 'Sign in with Google'}
      </button>
      <button type="button" onClick={() => { signIn(true); }} disabled={busy} className="min-h-[44px] w-full text-[15px] font-semibold sf-mut">
        Sign-in not opening? Try another way
      </button>
    </div>
  );
}

/** Parts with reading left: unread today first (the first is `next`), then plan order. */
function activeParts({ progress, completedBooks, history }: AppState, today: string): Part[] {
  const doneToday = partsReadToday(history, completedBooks, today);
  const { catProgress } = computeProgressStats(progress, completedBooks);
  const next = CATEGORIES.find((c) => !doneToday.has(c.id) && !isCategoryComplete(c.id, completedBooks))?.id;
  const status = (id: string): PartStatus => {
    if (!doneToday.has(id)) return { kind: id === next ? 'next' : 'toRead' };
    const last = history.find((h) => h.localDate === today && h.categoryId === id);
    return { kind: 'read', what: last ? `${last.bookName} ${last.chapter}` : 'Today' };
  };
  return CATEGORIES.flatMap((cat): Part[] => {
    const prog = progress.find((p) => p.categoryId === cat.id);
    const pos = prog && readingPosition(prog, completedBooks);
    return prog && pos ? [{ cat, prog, pos, pct: catProgress[cat.id].pct, status: status(cat.id) }] : [];
  }).sort((a, b) => Number(a.status.kind === 'read') - Number(b.status.kind === 'read'));
}

export default function Dashboard() {
  const today = useToday();
  const parts = activeParts(useAppState(), today);

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-8 pt-1 pb-5 lg:py-10 flex flex-col gap-3.5 sm:gap-5 lg:grid lg:grid-cols-12 lg:gap-6">
      <div className="contents lg:flex lg:col-span-4 lg:flex-col lg:gap-5">
        <h1 className="sr-only">The Daily Logos</h1>
        <ProverbCard today={today} />
        <TodayCard today={today} />
        <ResumeCard today={today} />
        <DevotionalsCard today={today} />
      </div>
      <div className="contents lg:flex lg:col-span-8 lg:flex-col lg:gap-5">
        <div className="order-4 lg:order-none grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-5">
          <SignInCard />
          {parts.map((part) => <PartCard key={part.cat.id} part={part} />)}
        </div>
        <FinishedParts />
      </div>
    </div>
  );
}
