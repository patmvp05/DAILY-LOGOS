import { useState } from 'react';
import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react';
import { format, isToday } from 'date-fns';
import { resolveBibleVersion } from '../constants';
import { describeVerses, type ChapterCheck } from '../lib/chapterCheck';
import { refetchChapterText } from '../lib/chapterText';
import { upcoming } from '../lib/plan';
import { CHAPTERS_AHEAD } from '../lib/prefetchBible';
import { getTextCheck, textCheckKey, useTextCheckVersion } from '../lib/textCheckLog';
import { cn } from '../lib/utils';
import { useAppState } from '../state/store';

// A chapter missing 72 verses once looked normal; these say plainly whether the
// text on screen (and the chapters preloaded for the next days) passed the check.

const ALERT = 'rounded-2xl border border-red-500/30 bg-red-500/5 text-red-700 dark:text-red-400';
const RETRY = 'inline-flex items-center gap-2 rounded-full bg-red-600 font-bold uppercase tracking-widest text-white';

/** Under a chapter's title in the reader and the daily proverb. */
export function TextCheckBadge({ check, onRetry }: { check: ChapterCheck | undefined; onRetry: () => void }) {
  if (!check) return null;
  if (check.ok) {
    const n = check.footnoted.length;
    return (
      <p data-testid="text-check-ok" className="-mt-6 mb-8 flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
        <ShieldCheck size={14} className="text-brand shrink-0" />
        <span>
          All {check.lastVerse} verses checked
          {n > 0 && <span className="opacity-70"> · {describeVerses(check.footnoted)} {n === 1 ? 'is a footnote' : 'are footnotes'} in this translation</span>}
        </span>
      </p>
    );
  }
  return (
    <div role="alert" data-testid="text-check-failed" className={cn(ALERT, '-mt-4 mb-8 p-4 text-[14px]')}>
      <p className="flex items-center gap-2 font-bold">
        <AlertTriangle size={16} className="shrink-0" />
        This chapter didn't pass the text check
      </p>
      <p className="mt-1 leading-relaxed">{check.problems.join('. ')}.</p>
      <button type="button" onClick={onRetry} className={cn(RETRY, 'mt-3 px-4 py-2 text-[12px] active:scale-95')}>
        <RefreshCw size={13} />
        Download again
      </button>
    </div>
  );
}

/** Today card: the preloaded chapters (next 7 per part + today's proverb) all passed, or which failed. */
export function TextCheckSummary({ proverbChapter }: { proverbChapter: number }) {
  useTextCheckVersion();
  const { progress, completedBooks, settings } = useAppState();
  const [fixing, setFixing] = useState(false);
  const version = resolveBibleVersion(settings.bibleVersion);
  const rows = [...progress.flatMap((p) => upcoming(p, completedBooks, CHAPTERS_AHEAD)), { bookName: 'Proverbs', chapter: proverbChapter }]
    .map((c) => ({ ...c, entry: getTextCheck(textCheckKey(version, c.bookName, c.chapter)) }));
  const failed = rows.filter((r) => r.entry?.ok === false);

  if (failed.length > 0) {
    const fix = async () => {
      setFixing(true);
      for (const r of failed) await refetchChapterText(r.bookName, r.chapter, version).catch(() => undefined);
      setFixing(false);
    };
    return (
      <div role="alert" data-testid="text-check-summary-failed" className={cn(ALERT, 'p-3')}>
        <p className="flex items-start gap-2 text-[12px] font-semibold">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>{failed.map((r) => `${r.bookName} ${r.chapter}`).join(', ')} didn't pass the text check.</span>
        </p>
        <button type="button" onClick={() => { void fix(); }} disabled={fixing} className={cn(RETRY, 'mt-2 px-3 py-1.5 text-[11px] disabled:opacity-60')}>
          <RefreshCw size={12} className={cn(fixing && 'animate-spin')} />
          {fixing ? 'Downloading…' : 'Download again'}
        </button>
      </div>
    );
  }

  const checked = rows.filter((r) => r.entry).length;
  const latest = Math.max(...rows.map((r) => r.entry?.at ?? 0));
  const done = checked === rows.length;
  return (
    <div data-testid="text-check-summary" className="flex items-start gap-2">
      <ShieldCheck size={15} className={cn('mt-0.5 shrink-0', done ? 'text-brand' : 'text-[var(--text-secondary)]')} />
      <div className="min-w-0">
        <p className="text-[12px] font-semibold text-[var(--text-primary)]">
          {done ? `All ${rows.length}` : `${checked} of ${rows.length}`} preloaded chapters checked
        </p>
        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
          {done
            ? `Every verse present · ${isToday(latest) ? 'Today' : format(latest, 'MMM d')} at ${format(latest, 'h:mm a')}`
            : 'The rest are checked as they download'}
        </p>
      </div>
    </div>
  );
}
