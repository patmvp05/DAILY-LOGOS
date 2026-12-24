import { useState } from 'react';
import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react';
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

const ALERT = 'rounded-[var(--r-tile)] bg-[#c81e1e] text-white p-4 text-[15px]';
const RETRY = 'mt-3 min-h-[44px] inline-flex items-center gap-2 px-4 rounded-[var(--r-btn)] bg-white text-[#a31515] text-[15px] font-bold disabled:opacity-60';

/** Under a chapter's title in the reader and the daily proverb. */
export function TextCheckBadge({ check, onRetry }: { check: ChapterCheck | undefined; onRetry: () => void }) {
  if (!check) return null;
  if (check.ok) {
    const n = check.footnoted.length;
    return (
      <p data-testid="text-check-ok" className="mt-1.5 mb-6 flex items-start gap-1.5 text-[15px] font-semibold text-[var(--text-secondary)]">
        <ShieldCheck size={18} className="text-accent shrink-0 mt-0.5" />
        <span>
          All {check.lastVerse} verses checked
          {n > 0 && <span>. {describeVerses(check.footnoted).replace(/^v/, 'V')} {n === 1 ? 'is a footnote' : 'are footnotes'} in this translation</span>}
        </span>
      </p>
    );
  }
  return (
    <div role="alert" data-testid="text-check-failed" className={cn(ALERT, 'mt-3 mb-6')}>
      <p className="flex items-center gap-2 font-bold">
        <AlertTriangle size={16} className="shrink-0" />
        This chapter didn't pass the text check
      </p>
      <p className="mt-1 leading-relaxed">{check.problems.join('. ')}.</p>
      <button type="button" onClick={onRetry} className={RETRY}>
        <RefreshCw size={16} />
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
      <div role="alert" data-testid="text-check-summary-failed" className={ALERT}>
        <p className="flex items-start gap-2 font-semibold">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>{failed.map((r) => `${r.bookName} ${r.chapter}`).join(', ')} didn't pass the text check.</span>
        </p>
        <button type="button" onClick={() => { void fix(); }} disabled={fixing} className={RETRY}>
          <RefreshCw size={16} className={cn(fixing && 'animate-spin')} />
          {fixing ? 'Downloading…' : 'Download again'}
        </button>
      </div>
    );
  }

  const checked = rows.filter((r) => r.entry).length;
  return (
    <p data-testid="text-check-summary" className="flex items-center gap-2 text-[15px] font-semibold sf-mut">
      <ShieldCheck size={18} className="shrink-0" />
      {checked === rows.length ? `All ${checked} saved chapters checked` : `${checked} of ${rows.length} chapters checked, saving the rest`}
    </p>
  );
}
