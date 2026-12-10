import { useEffect, useState } from 'react';
import { BookOpen, Check, ChevronRight, Cloud, LogIn, Minus, Plus, RefreshCw } from 'lucide-react';
import { CATEGORIES, type Category } from '../constants';
import { login, useAuth } from '../hooks/useAuth';
import { useToday } from '../hooks/useToday';
import { getChapterInfo } from '../lib/bibleCache';
import { DAILY_PROVERB_PART_ID, readingPosition } from '../lib/plan';
import { computeProgressStats, partsReadToday } from '../lib/stats';
import { cn } from '../lib/utils';
import { readNext, stepBack, useAppState } from '../state/store';
import { openOverlay } from '../state/ui';
import type { AppState, Progress } from '../types';
import { DevotionalsCard, FinishedParts, LABEL, ProverbCard, ResumeCard, TodayCard } from './DashboardCards';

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

/** Read today: dimmed, with a note when the daily proverb is what counted (Wisdom). */
type PartStatus = { kind: 'toRead' } | { kind: 'read'; note: string | null };

interface Part {
  cat: Category;
  number: number;
  prog: Progress;
  /** Where + reads next: never a finished book, whatever the stored pointer says. */
  pos: Progress;
  pct: number;
  status: PartStatus;
}

const ROUND = 'rounded-full flex items-center justify-center transition-all duration-200 active:scale-95';

function PartControls({ part }: { part: Part }) {
  const { cat, prog, pos, pct } = part;
  return (
    <div className="flex items-center gap-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => { stepBack(cat.id); }} disabled={pos !== prog || pos.chapter <= 1} title="Go back one chapter" aria-label={`${cat.name}: back one chapter`}
          className={cn(ROUND, 'w-10 h-10 border disabled:opacity-40 disabled:pointer-events-none border-[var(--border-color)] hover:bg-[var(--text-primary)] hover:text-white dark:hover:bg-white dark:hover:text-black hover:border-transparent')}>
          <Minus size={16} />
        </button>
        <button type="button" onClick={() => { readNext(cat.id); }} title="Advance chapter" aria-label={`${cat.name}: mark chapter read`}
          className={cn(ROUND, 'w-12 h-12 border-2 shadow-sm border-brand text-brand hover:bg-brand hover:text-white dark:hover:bg-brand')}>
          <Plus size={24} />
        </button>
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <div className="flex justify-between items-center px-0.5 text-[10px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">
          <span>{pct}%</span>
          <span className="hidden xs:inline opacity-60">OF {cat.name}</span>
        </div>
        <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${cat.name} reading progress`}
          className="relative w-full h-[8px] rounded-full overflow-hidden bg-[var(--bg-tertiary)]">
          <div className="h-full rounded-full transition-all duration-500 ease-out bg-brand shimmer-effect" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  );
}

function StatusLine({ status }: { status: PartStatus }) {
  switch (status.kind) {
    case 'toRead':
      return <span className="text-[9px] font-bold uppercase text-brand animate-pulse tracking-widest block leading-none mt-1">Next to Read</span>;
    case 'read':
      return status.note && (
        <span className="text-[9px] font-bold uppercase text-brand tracking-widest leading-none mt-1 flex items-center gap-1">
          <Check size={10} strokeWidth={3.5} />
          {status.note}
        </span>
      );
  }
}

function PartCard({ part }: { part: Part }) {
  const { cat, number, pos, status } = part;
  const book = cat.books[pos.bookIndex];
  const info = useChapterInfo(book.name, pos.chapter, useAppState().settings.bibleVersion);
  const read = status.kind === 'read';
  const openReader = () => { openOverlay({ kind: 'reader', categoryId: cat.id }); };
  return (
    <div data-testid={`category-card-${cat.id}`} className="relative p-8 h-60 flex flex-col justify-between group transition-all duration-300 overflow-hidden cb-card border border-[var(--border-color)] hover:border-brand hover:translate-y-[-2px] shadow-sm hover:shadow-md">
      <div className="flex flex-col h-full justify-between relative">
        <div className={cn('absolute top-0 -left-8 w-1 h-full transition-all rounded-full bg-brand', !read && 'opacity-0 group-hover:opacity-100')} />
        <div className="border-l-4 border-brand pl-4 -ml-8 flex flex-col gap-1">
          <span className={cn(LABEL, 'block leading-none text-[var(--text-secondary)]')}>
            PART 0{number} / {cat.name} {info && `· ~${info.readTime} MIN`}
          </span>
          <StatusLine status={status} />
          <div className="flex items-center gap-2 mt-2">
            <button type="button" onClick={openReader} title="Read this chapter" className="group/btn flex items-center gap-2 text-left min-w-0 flex-1">
              <h3 className={cn('text-3xl font-bold tracking-tighter transition-transform uppercase group-hover/btn:scale-[1.01] truncate', read ? 'text-zinc-400 dark:text-zinc-600' : 'text-[var(--text-primary)]')}>
                {book.name} {pos.chapter}
              </h3>
              <BookOpen size={18} className="shrink-0 transition-all opacity-0 group-hover/btn:opacity-100 text-brand" />
            </button>
            <button type="button" onClick={() => { openOverlay({ kind: 'bookPicker', categoryId: cat.id }); }} title="Switch book"
              className="shrink-0 p-1.5 rounded-full transition-colors text-brand hover:bg-brand/10">
              <ChevronRight size={20} />
            </button>
          </div>
          {info ? (
            <button type="button" onClick={openReader} title="Read this chapter"
              className="text-xs font-medium italic line-clamp-1 opacity-70 mt-1 text-left hover:opacity-100 transition-opacity text-[var(--text-secondary)]">
              {info.firstVerse}
            </button>
          ) : <div className="h-4 w-32 bg-[var(--bg-tertiary)] mt-1 rounded animate-pulse" />}
        </div>
        <PartControls part={part} />
      </div>
    </div>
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
    <div className={cn('relative p-8 h-auto border-2 border-brand bg-brand/[0.03] flex flex-col justify-between group transition-all duration-300 rounded-[24px] overflow-hidden text-left shadow-sm hover:shadow-md', busy && 'opacity-60')}>
      <div className="absolute top-0 left-0 w-full h-1.5 bg-brand" />
      <div className="absolute -right-8 -top-8 w-32 h-32 bg-brand/5 rounded-full blur-3xl group-hover:bg-brand/10 transition-all" />
      <div className="mb-4">
        <span className={cn(LABEL, 'text-brand flex items-center gap-2')}>
          <Cloud size={14} className="animate-pulse" />
          Cloud Backup
        </span>
        <h3 className="text-[22px] font-bold tracking-tight mt-2 text-[var(--text-primary)]">Sync Your Progress</h3>
        <p className="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed tracking-tight">Pick up where you left off on your phone, iPad, or computer.</p>
      </div>
      <div className="space-y-4">
        <button type="button" onClick={() => { signIn(false); }} disabled={busy} className="cb-button-brand w-full sm:w-auto">
          {busy ? <RefreshCw size={18} className="animate-spin mr-2" /> : <LogIn size={18} className="mr-2" />}
          {busy ? 'Connecting...' : 'Enable Sync Now'}
        </button>
        <button type="button" onClick={() => { signIn(true); }} disabled={busy}
          className="block text-[11px] text-[var(--text-secondary)] font-bold tracking-wide hover:text-brand transition-colors focus:outline-none cursor-pointer mt-4">
          Safari User? Try Alternative mode
        </button>
      </div>
    </div>
  );
}

/** Parts with reading left: unread today first, then plan order (sort is stable). */
function activeParts({ progress, completedBooks, history }: AppState, today: string): Part[] {
  const doneToday = partsReadToday(history, completedBooks, today);
  const { catProgress } = computeProgressStats(progress, completedBooks);
  const day = Number(today.slice(8, 10));
  const proverbRead = history.some((h) => h.bookName === 'Proverbs' && h.chapter === day && h.localDate === today);
  const proverbNote = proverbRead ? `Proverbs ${day} read today` : null;
  const status = (id: string): PartStatus => doneToday.has(id)
    ? { kind: 'read', note: id === DAILY_PROVERB_PART_ID ? proverbNote : null }
    : { kind: 'toRead' };
  return CATEGORIES.flatMap((cat, i): Part[] => {
    const prog = progress.find((p) => p.categoryId === cat.id);
    const pos = prog && readingPosition(prog, completedBooks);
    return prog && pos ? [{ cat, number: i + 1, prog, pos, pct: catProgress[cat.id].pct, status: status(cat.id) }] : [];
  }).sort((a, b) => Number(a.status.kind === 'read') - Number(b.status.kind === 'read'));
}

export default function Dashboard() {
  const today = useToday();
  const parts = activeParts(useAppState(), today);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-5 lg:py-12 flex flex-col gap-4 sm:gap-5 lg:grid lg:grid-cols-12 lg:gap-10 transition-opacity duration-300">
      <div className="contents lg:flex lg:col-span-4 lg:flex-col lg:gap-6">
        <div className="hidden lg:block mb-2">
          <p className={cn(LABEL, 'text-brand mb-2')}>λóγος</p>
          <h1 className="text-5xl xl:text-6xl font-black leading-none tracking-tighter text-[var(--text-primary)]">The Daily<br />Logos</h1>
        </div>
        <ProverbCard today={today} />
        <TodayCard today={today} />
        <ResumeCard today={today} />
        <DevotionalsCard today={today} />
        <footer className="text-[10px] text-zinc-400 uppercase tracking-[0.2em] font-black pt-4 hidden lg:block opacity-60">
          Daily Logos &copy; {today.slice(0, 4)}
        </footer>
      </div>
      <div className="contents lg:flex lg:col-span-8 lg:flex-col lg:gap-6">
        <div className="order-4 lg:order-none grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
          <SignInCard />
          {parts.map((part) => <PartCard key={part.cat.id} part={part} />)}
        </div>
        <FinishedParts />
      </div>
    </div>
  );
}
