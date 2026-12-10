import { ArrowRight, BookOpen, Check, ChevronRight, Cloud, ExternalLink, Flame, Layers, Play, Sparkles } from 'lucide-react';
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
import { TextCheckSummary } from './TextCheck';

// The dashboard's cards. Each reads the stores itself and carries its own
// phone `order-*` (see Dashboard.tsx).

export const LABEL = 'text-[11px] uppercase tracking-widest font-bold';
const PILL = 'flex items-center justify-center gap-2 py-3 rounded-full border text-[13px] font-semibold active:scale-[0.98] transition-transform';

/** Today's proverb is the chapter matching the day of the month. */
const proverbChapter = (today: string) => Number(today.slice(8, 10));

const proverbReadToday = (history: HistoryEntry[], today: string) =>
  history.some((h) => h.bookName === 'Proverbs' && h.chapter === proverbChapter(today) && h.localDate === today);

/** A calendar page: the month over today's date, which is also the proverb's chapter. */
function DateTile({ today, read }: { today: string; read: boolean }) {
  return (
    <div className="relative shrink-0" aria-hidden="true">
      <div className="w-14 h-14 rounded-2xl overflow-hidden flex flex-col bg-[var(--bg-primary)] border border-[var(--border-color)] shadow-sm">
        <span className="bg-brand text-white text-[10px] font-bold uppercase tracking-widest leading-none py-[5px] text-center">
          {format(parseISO(today), 'MMM')}
        </span>
        <span className="flex-1 flex items-center justify-center text-[24px] font-bold tracking-tighter tabular-nums leading-none text-[var(--text-primary)]">
          {proverbChapter(today)}
        </span>
      </div>
      {read && (
        <span className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-brand text-white flex items-center justify-center ring-2 ring-[var(--bg-secondary)]">
          <Check size={13} strokeWidth={3.5} />
        </span>
      )}
    </div>
  );
}

/** Always first: it doubles as the date. A slim "Read today" row once read. */
export function ProverbCard({ today }: { today: string }) {
  const { history, settings } = useAppState();
  const chapter = proverbChapter(today);
  const { proverbSnippet, isFetchingProverb } = useProverb(chapter, settings.bibleVersion);
  const open = () => { openOverlay({ kind: 'proverb' }); };
  if (proverbReadToday(history, today)) {
    return (
      <button type="button" onClick={open} data-testid="proverb-card" aria-label={`Proverbs ${chapter}, read today. Open it again`}
        className="order-1 lg:order-none dl-card-interactive w-full text-left p-4 flex items-center gap-4">
        <DateTile today={today} read />
        <div className="min-w-0 flex-1">
          <p className={cn(LABEL, 'text-[var(--text-secondary)]')}>Daily Proverb</p>
          <p className="text-[20px] font-bold tracking-tighter leading-tight text-[var(--text-primary)] mt-0.5">Proverbs {chapter}</p>
          <p className="text-[12px] font-semibold text-brand mt-0.5 truncate">Read today · {format(parseISO(today), 'EEEE, MMMM d')}</p>
        </div>
        <ChevronRight size={18} className="shrink-0 text-[var(--text-secondary)]" />
      </button>
    );
  }
  return (
    <button type="button" onClick={open} data-testid="proverb-card"
      className="order-1 lg:order-none dl-card-interactive w-full text-left p-5 sm:p-6 relative overflow-hidden group">
      <Sparkles size={40} className="absolute top-5 right-5 text-brand/20 dark:text-brand/40 group-hover:scale-110 transition-transform" />
      <div className="flex items-center gap-4 pr-12">
        <DateTile today={today} read={false} />
        <div className="min-w-0">
          <p className={cn(LABEL, 'text-[var(--text-secondary)]')}>Daily Proverb · {format(parseISO(today), 'EEEE')}</p>
          <h2 className="text-[28px] font-bold tracking-tighter leading-tight text-[var(--text-primary)] mt-0.5">Proverbs {chapter}</h2>
        </div>
      </div>
      {isFetchingProverb ? (
        <div className="space-y-2 animate-pulse mt-4">
          <div className="h-4 bg-[var(--border-color)] rounded w-3/4" />
          <div className="h-4 bg-[var(--border-color)] rounded w-1/2" />
        </div>
      ) : proverbSnippet && (
        <p className="mt-4 text-[15px] leading-relaxed text-[var(--text-secondary)] line-clamp-2">"{proverbSnippet}"</p>
      )}
      <p className="mt-3 text-xs font-semibold text-brand">Read today's proverb &rarr;</p>
    </button>
  );
}

function weekDot(read: boolean, isToday: boolean): string {
  if (read) return 'bg-brand';
  return isToday ? 'border border-dashed border-brand/60' : 'bg-[var(--bg-tertiary)]';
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
        <div className="min-w-0">
          <p className={cn(LABEL, 'text-brand mb-2')}>Day {dayNumber(settings.startDate, today)}</p>
          <div className="flex items-baseline gap-2">
            <span className="text-[40px] leading-none font-bold tracking-tighter tabular-nums text-[var(--text-primary)]">{done.size}</span>
            <span className="text-xs font-bold uppercase tracking-widest text-[var(--text-secondary)]">of {active.length} parts today</span>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="flex items-center justify-end gap-1.5">
            <Flame size={18} className="text-brand" />
            <span className="text-[28px] leading-none font-bold tracking-tighter tabular-nums text-[var(--text-primary)]">{streak(history, today)}</span>
          </div>
          <p className="text-[10px] uppercase tracking-widest font-bold text-[var(--text-secondary)] mt-2">Day streak</p>
          <div className="flex justify-end gap-1 mt-2" role="img" aria-label={`Read on ${week.filter((d) => readDays.has(d)).length} of the last 7 days`}>
            {week.map((d) => <span key={d} className={cn('w-2 h-2 rounded-full', weekDot(readDays.has(d), d === today))} />)}
          </div>
        </div>
      </div>
      {active.length > 0 && (
        <div className="grid gap-1.5 mt-5" style={{ gridTemplateColumns: `repeat(${active.length}, minmax(0, 1fr))` }} aria-hidden="true">
          {active.map((c) => <div key={c.id} className={cn('h-1.5 rounded-full', done.has(c.id) ? 'bg-brand' : 'bg-[var(--bg-tertiary)]')} />)}
        </div>
      )}
    </>
  );
}

function chaptersLine(names: string[]): string {
  if (names.length === 0) return 'No chapters yet';
  return names.length <= 2 ? names.join(' · ') : `${names.length} chapters`;
}

/** Minutes read today and whole-Bible progress. */
function TodayNumbers({ today }: { today: string }) {
  const { history, progress, completedBooks } = useAppState();
  const read = history.filter((h) => h.localDate === today && h.categoryId !== 'devotional');
  const minutes = Math.round(read.reduce((sum, h) => sum + (h.readTime ?? BOOK_READ_MINUTES[h.bookName] ?? DEFAULT_BOOK_MINUTES), 0));
  const { overallProgress: pct, totalRead, totalChaptersCount } = computeProgressStats(progress, completedBooks);
  return (
    <div className="grid grid-cols-2 gap-5 mt-5 pt-5 border-t border-[var(--border-color)]">
      <div className="min-w-0">
        <p className={cn(LABEL, 'text-[var(--text-secondary)]')}>Read today</p>
        <p className="mt-1.5 flex items-baseline gap-1">
          <span className={cn('text-[26px] leading-none font-bold tracking-tighter tabular-nums', minutes === 0 ? 'text-[var(--text-secondary)] opacity-50' : 'text-[var(--text-primary)]')}>
            {minutes}
          </span>
          <span className="text-[11px] font-bold uppercase tracking-widest text-brand">min</span>
        </p>
        <p className="text-[11px] font-medium text-[var(--text-secondary)] mt-2 truncate">{chaptersLine(read.map((h) => `${h.bookName} ${h.chapter}`))}</p>
      </div>
      <div className="min-w-0">
        <p className={cn(LABEL, 'text-[var(--text-secondary)]')}>Whole Bible</p>
        <p className="mt-1.5 flex items-baseline gap-0.5">
          <span className="text-[26px] leading-none font-bold tracking-tighter tabular-nums text-[var(--text-primary)]">{pct}</span>
          <span className="text-[11px] font-bold uppercase tracking-widest text-brand">%</span>
        </p>
        <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Whole Bible progress" className="mt-2 h-1.5 rounded-full overflow-hidden bg-[var(--bg-tertiary)]">
          <div className={cn('h-full rounded-full bg-brand transition-all duration-700 ease-out', pct < 100 && 'shimmer-effect')} style={{ width: `${pct}%` }} />
        </div>
        <p className="text-[11px] font-medium text-[var(--text-secondary)] mt-1.5 tabular-nums truncate">
          {totalRead.toLocaleString()} of {totalChaptersCount.toLocaleString()} chapters
        </p>
      </div>
    </div>
  );
}

export function TodayCard({ today }: { today: string }) {
  const { scriptureSprints } = useAppState();
  const sprintHours = Object.values(scriptureSprints.find((s) => s.date === today)?.hours ?? {}).filter((h) => h?.done).length;
  return (
    <section aria-label="Today" data-testid="today-card" className="order-2 lg:order-none dl-card p-5 sm:p-6">
      <TodayHeader today={today} />
      <TodayNumbers today={today} />
      <div className="mt-5"><TextCheckSummary proverbChapter={proverbChapter(today)} /></div>
      <div className="grid grid-cols-2 gap-3 mt-5">
        <button type="button" onClick={() => { openOverlay({ kind: 'plan', categoryId: 'all' }); }}
          className={cn(PILL, 'border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)]')}>
          <Layers size={14} />
          Full Plan
        </button>
        <button type="button" onClick={() => { openOverlay({ kind: 'sprint' }); }}
          className={cn(PILL, sprintHours > 0 ? 'border-brand bg-brand/10 text-brand' : 'border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)]')}>
          <Flame size={14} className="text-brand" />
          {sprintHours > 0 ? `Sprint ${sprintHours}/24` : '24-Hour Sprint'}
        </button>
      </div>
    </section>
  );
}

function syncBadge(s: SyncStatus): { text: string; cls: string } | null {
  switch (s.kind) {
    case 'syncing': return { text: 'Syncing…', cls: 'text-brand animate-pulse' };
    case 'offline': return { text: 'Offline', cls: 'text-zinc-400' };
    case 'error': return { text: 'Sync error', cls: 'text-red-500' };
    case 'idle':
    case 'synced': return null;
  }
}

/** Back into the part read last, at the chapter + would read next. */
export function ResumeCard({ today }: { today: string }) {
  const { history, progress, completedBooks } = useAppState();
  const sync = syncBadge(useSyncStatus());
  const last = lastPlanRead(history, completedBooks);
  const cat = CATEGORIES.find((c) => c.id === last?.categoryId);
  const prog = progress.find((p) => p.categoryId === cat?.id);
  const pos = prog && readingPosition(prog, completedBooks);
  if (!last || !cat || !pos) return null;
  const title = `${cat.books[pos.bookIndex].name} ${pos.chapter}`;
  return (
    <button type="button" onClick={() => { openOverlay({ kind: 'reader', categoryId: cat.id }); }} aria-label={`Resume reading ${title}`}
      className="order-3 lg:order-none dl-card-interactive w-full text-left p-4 sm:p-5 flex items-center gap-4 group">
      <span className="w-14 h-14 rounded-full bg-brand text-white flex items-center justify-center shrink-0 shadow-md shadow-brand/20 group-hover:scale-105 transition-transform">
        <Play size={22} fill="currentColor" className="ml-1" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 min-w-0">
          <span className={cn(LABEL, 'text-brand shrink-0')}>Resume reading</span>
          <span className={cn(LABEL, 'text-[var(--text-secondary)] truncate')}>· {cat.name}</span>
          {sync && (
            <span className={cn('flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest shrink-0', sync.cls)}>
              <Cloud size={11} />
              {sync.text}
            </span>
          )}
        </span>
        <span className="block text-[22px] font-bold tracking-tighter leading-tight text-[var(--text-primary)] truncate mt-0.5">{title}</span>
        <span className="block text-[11px] font-medium text-[var(--text-secondary)] mt-0.5 truncate">Last read {formatLastRead(last.timestamp, today)}</span>
      </span>
      <ArrowRight size={22} className="shrink-0 text-[#8B909A] group-hover:translate-x-1 transition-transform" />
    </button>
  );
}

const ROW = 'w-full flex items-center gap-3 px-4 text-left group active:scale-[0.99] transition-transform';

/** A finished part takes one slim row; tapping it opens the part's Full Plan. */
export function FinishedParts() {
  const { progress, completedBooks } = useAppState();
  const parts = CATEGORIES.map((cat, i) => ({ cat, number: i + 1 })).filter(({ cat }) => isCategoryComplete(cat.id, completedBooks));
  if (parts.length === 0) return null;
  const { catProgress } = computeProgressStats(progress, completedBooks);
  return (
    <section aria-label="Finished parts" data-testid="finished-parts" className="order-5 lg:order-none dl-card p-2">
      <p className={cn(LABEL, 'px-4 pt-2 pb-1 text-[var(--text-secondary)]')}>Finished</p>
      <div className="divide-y divide-[var(--border-color)]">
        {parts.map(({ cat, number }) => (
          <button key={cat.id} type="button" onClick={() => { openOverlay({ kind: 'plan', categoryId: cat.id }); }}
            data-testid={`finished-part-${cat.id}`} className={cn(ROW, 'py-3')}>
            <span className="w-8 h-8 rounded-full bg-brand text-white flex items-center justify-center shrink-0">
              <Check size={16} strokeWidth={3} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold tracking-tight text-[var(--text-primary)] truncate">{cat.name}</span>
              <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
                Part {String(number).padStart(2, '0')} · all {catProgress[cat.id].totalChapters.toLocaleString()} chapters read
              </span>
            </span>
            <span className="text-[10px] font-bold uppercase tracking-widest text-brand shrink-0">100%</span>
            <ChevronRight size={18} className="shrink-0 text-[var(--text-secondary)] group-hover:text-brand transition-colors" />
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
    <section aria-label="Daily devotionals" data-testid="devotionals-card" className="order-6 lg:order-none dl-card p-2">
      <p className={cn(LABEL, 'px-4 pt-2 pb-1 text-[var(--text-secondary)]')}>Daily Devotionals</p>
      <div className="divide-y divide-[var(--border-color)]">
        {customDevotionals.map((d) => (
          <button key={d.id} type="button" onClick={() => { openDevotional(d); }} className={cn(ROW, 'py-3.5')}>
            <span className="w-8 h-8 rounded-full bg-[var(--bg-primary)] border border-[var(--border-color)] flex items-center justify-center shrink-0 text-[var(--text-secondary)] group-hover:text-brand transition-colors">
              {getDevotionalSlug(d.id) === null ? <ExternalLink size={14} /> : <BookOpen size={14} />}
            </span>
            <span className="flex-1 min-w-0 text-[15px] font-semibold tracking-tight text-[var(--text-primary)] truncate">{d.name}</span>
            {read.has(d.name) ? (
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-brand shrink-0">
                <Check size={13} strokeWidth={3} />
                Read
              </span>
            ) : (
              <ChevronRight size={18} className="shrink-0 text-[var(--text-secondary)] group-hover:text-brand group-hover:translate-x-0.5 transition-all" />
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
