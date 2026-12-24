import { BookOpen, Check, ChevronRight, ExternalLink, Flame, Play } from 'lucide-react';
import { format, parseISO, subDays } from 'date-fns';
import { BOOK_READ_MINUTES, CATEGORIES, DEFAULT_BOOK_MINUTES } from '../constants';
import { useProverb } from '../hooks/useProverb';
import { getDevotionalSlug, interpolateDevotionalUrl } from '../lib/devotionalCatalog';
import { isCategoryComplete, readingPosition } from '../lib/plan';
import { computeProgressStats, dayNumber, formatLastRead, lastPlanRead, partsReadToday, streak } from '../lib/stats';
import { useSyncStatus, type SyncStatus } from '../lib/syncStatus';
import { cn } from '../lib/utils';
import { useAppState } from '../state/store';
import { openOverlay } from '../state/ui';
import type { Devotional, HistoryEntry } from '../types';
import { BigTitle } from './BigTitle';
import { TextCheckSummary } from './TextCheck';

// The dashboard's cards. Each reads the stores itself and carries its own
// phone `order-*` (see Dashboard.tsx). Colours come from the surface (.sf-*).

/** Today's proverb is the chapter matching the day of the month. */
const proverbChapter = (today: string) => Number(today.slice(8, 10));

const proverbReadToday = (history: HistoryEntry[], today: string) =>
  history.some((h) => h.bookName === 'Proverbs' && h.chapter === proverbChapter(today) && h.localDate === today);

/** Always first: it doubles as the date (Proverbs 30 on the 30th). */
export function ProverbCard({ today }: { today: string }) {
  const { history, settings } = useAppState();
  const chapter = proverbChapter(today);
  const { proverbSnippet, isFetchingProverb } = useProverb(chapter, settings.bibleVersion);
  const read = proverbReadToday(history, today);
  return (
    <button type="button" onClick={() => { openOverlay({ kind: 'proverb' }); }} data-testid="proverb-card"
      aria-label={`Proverbs ${chapter}, today's proverb${read ? ', read today' : ''}`}
      className="order-1 lg:order-none sf sf-hot w-full px-5 pt-5 pb-5 text-left active:scale-[0.99] transition-transform">
      <span className="block text-[16px] font-bold sf-mut mb-1">{format(parseISO(today), 'EEEE, MMM d')}</span>
      <BigTitle name="Proverbs" number={chapter} hero />
      {isFetchingProverb
        ? <span className="block mt-5 h-[52px] rounded-lg bg-[var(--s-track)] opacity-40 animate-pulse" />
        : proverbSnippet && <span className="block mt-5 text-[18px] font-semibold leading-[1.4] line-clamp-3">{proverbSnippet}</span>}
      <span className="mt-4 flex items-center gap-1.5 text-[16px] font-extrabold">
        {read ? <><Check size={19} strokeWidth={3.4} /> Read today</> : <>Read today's proverb <ChevronRight size={19} strokeWidth={3} /></>}
      </span>
    </button>
  );
}

function weekDot(read: boolean, isToday: boolean): string {
  if (read) return 'bg-[var(--s-fill)]';
  return isToday ? 'border-2 border-[var(--s-fill)]' : 'bg-[var(--s-track)]';
}

/** Day number, parts read today, and the streak with the last 7 days. */
function TodayHeader({ today }: { today: string }) {
  const { history, completedBooks, settings } = useAppState();
  const active = CATEGORIES.filter((c) => !isCategoryComplete(c.id, completedBooks));
  const done = partsReadToday(history, completedBooks, today);
  const readDays = new Set(history.filter((h) => h.categoryId !== 'devotional').map((h) => h.localDate));
  const week = Array.from({ length: 7 }, (_, i) => format(subDays(parseISO(today), 6 - i), 'yyyy-MM-dd'));
  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[16px] font-bold text-[var(--s-num)]">Day {dayNumber(settings.startDate, today)}</p>
          <div className="flex items-end gap-2.5 mt-3">
            <span className="display d-figure">{done.size}</span>
            <span className="text-[16px] font-bold leading-[1.15] sf-mut">of {active.length}<br />parts read</span>
          </div>
        </div>
        <div className="text-right">
          <div className="flex items-center justify-end gap-1.5">
            <Flame size={26} strokeWidth={2.4} className="text-[var(--s-num)]" />
            <span className="display d-title tabular-nums">{streak(history, today)}</span>
          </div>
          <p className="text-[15px] font-semibold sf-mut mt-1">day streak</p>
          <div className="flex justify-end gap-1 mt-2" role="img" aria-label={`Read on ${week.filter((d) => readDays.has(d)).length} of the last 7 days`}>
            {week.map((d) => <span key={d} className={cn('w-2.5 h-2.5 rounded-full', weekDot(readDays.has(d), d === today))} />)}
          </div>
        </div>
      </div>
      <div className="flex gap-1.5 mt-5" aria-hidden="true">
        {active.map((c) => <span key={c.id} className={cn('flex-1 h-3.5 rounded-full', done.has(c.id) ? 'bg-[var(--s-fill)]' : 'bg-[var(--s-track)]')} />)}
      </div>
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="display d-title tabular-nums">{value}</p>
      <p className="text-[15px] font-semibold sf-mut mt-1">{label}</p>
    </div>
  );
}

/** Minutes read today and whole-Bible progress. */
function TodayNumbers({ today }: { today: string }) {
  const { history, progress, completedBooks } = useAppState();
  const read = history.filter((h) => h.localDate === today && h.categoryId !== 'devotional');
  const minutes = Math.round(read.reduce((sum, h) => sum + (h.readTime ?? BOOK_READ_MINUTES[h.bookName] ?? DEFAULT_BOOK_MINUTES), 0));
  const { overallProgress, totalRead, totalChaptersCount } = computeProgressStats(progress, completedBooks);
  return (
    <div className="grid grid-cols-2 gap-3 mt-6">
      <Stat value={`${minutes} min`} label="Read today" />
      <Stat value={`${overallProgress}%`} label={`${totalRead.toLocaleString()} of ${totalChaptersCount.toLocaleString()} chapters`} />
    </div>
  );
}

export function TodayCard({ today }: { today: string }) {
  const { scriptureSprints } = useAppState();
  const sprintHours = Object.values(scriptureSprints.find((s) => s.date === today)?.hours ?? {}).filter((h) => h?.done).length;
  return (
    <section aria-label="Today" data-testid="today-card" className="order-2 lg:order-none sf sf-today p-5">
      <TodayHeader today={today} />
      <TodayNumbers today={today} />
      <div className="mt-5"><TextCheckSummary proverbChapter={proverbChapter(today)} /></div>
      <div className="grid grid-cols-2 gap-2.5 mt-5">
        <button type="button" onClick={() => { openOverlay({ kind: 'plan', categoryId: 'all' }); }} className="btn btn-plus px-2">Full Plan</button>
        <button type="button" onClick={() => { openOverlay({ kind: 'sprint' }); }} className="btn btn-minus px-2">
          {sprintHours > 0 ? `Sprint ${sprintHours}/24` : '24-Hour Sprint'}
        </button>
      </div>
    </section>
  );
}

function syncNote(s: SyncStatus): string | null {
  switch (s.kind) {
    case 'syncing': return 'Syncing…';
    case 'offline': return 'Offline';
    case 'error': return 'Sync error';
    case 'idle':
    case 'synced': return null;
  }
}

/** Back into the part read last, at the chapter + would read next. */
export function ResumeCard({ today }: { today: string }) {
  const { history, progress, completedBooks } = useAppState();
  const note = syncNote(useSyncStatus());
  const last = lastPlanRead(history, completedBooks);
  const cat = CATEGORIES.find((c) => c.id === last?.categoryId);
  const prog = progress.find((p) => p.categoryId === cat?.id);
  const pos = prog && readingPosition(prog, completedBooks);
  if (!last || !cat || !pos) return null;
  const title = `${cat.books[pos.bookIndex].name} ${pos.chapter}`;
  return (
    <button type="button" onClick={() => { openOverlay({ kind: 'reader', categoryId: cat.id }); }} aria-label={`Resume reading ${title}`}
      className="order-3 lg:order-none sf sf-line w-full p-4 flex items-center gap-4 text-left active:scale-[0.99] transition-transform">
      <span className="btn btn-plus btn-round w-[58px] h-[58px]"><Play size={24} fill="currentColor" className="ml-1" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold sf-mut truncate">{note ?? `Resume reading, ${formatLastRead(last.timestamp, today)}`}</span>
        <span className="block display d-section truncate mt-0.5">{title}</span>
      </span>
    </button>
  );
}

const ROW = 'w-full min-h-[56px] flex items-center gap-3 text-left text-[17px] font-bold active:opacity-60 transition-opacity';

/** A finished part takes one slim row; tapping it opens the part's Full Plan. */
export function FinishedParts() {
  const { completedBooks } = useAppState();
  const parts = CATEGORIES.filter((cat) => isCategoryComplete(cat.id, completedBooks));
  if (parts.length === 0) return null;
  return (
    <section aria-label="Finished parts" data-testid="finished-parts" className="order-5 lg:order-none sf px-5 pt-5 pb-2">
      <h2 className="display d-section mb-1">Finished</h2>
      <div className="divide-y-2 divide-[var(--s-track)]">
        {parts.map((cat) => (
          <button key={cat.id} type="button" onClick={() => { openOverlay({ kind: 'plan', categoryId: cat.id }); }} data-testid={`finished-part-${cat.id}`} className={ROW}>
            <Check size={22} strokeWidth={3.2} className="shrink-0 text-accent" />
            <span className="flex-1 min-w-0 truncate">{cat.name}</span>
            <ChevronRight size={20} strokeWidth={2.6} className="shrink-0" />
          </button>
        ))}
      </div>
    </section>
  );
}

/** In-app reader for the devotionals we host, the source site for the rest. */
function openDevotional(d: Devotional) {
  const slug = getDevotionalSlug(d.id);
  openOverlay(slug === null
    ? { kind: 'externalDevotional', name: d.name, url: interpolateDevotionalUrl(d.url) }
    : { kind: 'devotional', id: d.id, slug, name: d.name });
}

export function DevotionalsCard({ today }: { today: string }) {
  const { customDevotionals, history } = useAppState();
  if (customDevotionals.length === 0) return null;
  const read = new Set(history.filter((h) => h.categoryId === 'devotional' && h.localDate === today).map((h) => h.bookName));
  return (
    <section aria-label="Daily devotionals" data-testid="devotionals-card" className="order-6 lg:order-none sf px-5 pt-5 pb-2">
      <h2 className="display d-section mb-1">Devotionals</h2>
      <div className="divide-y-2 divide-[var(--s-track)]">
        {customDevotionals.map((d) => (
          <button key={d.id} type="button" onClick={() => { openDevotional(d); }} className={ROW}>
            {getDevotionalSlug(d.id) === null ? <ExternalLink size={21} className="shrink-0 text-accent" /> : <BookOpen size={21} className="shrink-0 text-accent" />}
            <span className="flex-1 min-w-0 truncate">{d.name}</span>
            {read.has(d.name) ? <Check size={22} strokeWidth={3.2} className="shrink-0 text-accent" aria-label="Read today" /> : <ChevronRight size={20} strokeWidth={2.6} className="shrink-0" />}
          </button>
        ))}
      </div>
    </section>
  );
}
