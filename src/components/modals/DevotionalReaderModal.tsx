import { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { format, parse, isValid } from 'date-fns';
import { getDevotional, type DevotionalContent } from '../../lib/devotionalContent';
import { getDevotionalAuthor, getLocalMonthDay } from '../../lib/devotionalCatalog';
import { atScrollEnd, useLoad } from '../../lib/readerLayout';
import { useTapGuard } from '../../hooks/useOverlayDismiss';
import { logDevotional } from '../../state/store';
import { closeOverlay } from '../../state/ui';
import { Loaded, ReaderWindow, Scroller } from './ReaderModal';

const LONG_DATE = 'EEEE, MMMM do';

/**
 * The devotional's own 'MM-dd', at its most recent real occurrence: this year,
 * else last year. '02-29' in a non-leap year is an Invalid Date, and format()
 * on it throws (it once white-screened this window).
 */
function devotionalDate(monthDay: string): string {
  const now = new Date();
  for (const year of [now.getFullYear(), now.getFullYear() - 1]) {
    const d = parse(monthDay, 'MM-dd', new Date(year, 0, 1));
    if (isValid(d) && d.getTime() <= now.getTime()) return format(d, LONG_DATE);
  }
  const leap = parse(monthDay, 'MM-dd', new Date(2024, 0, 1));
  return isValid(leap) ? format(leap, 'MMMM do') : format(now, LONG_DATE);
}

/** My Utmost and Insight have real titles; Morning & Evening and Streams only repeat the date. */
const MONTH_DAY = /(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}/;

function Reading({ data, author, onDone }: { data: DevotionalContent; author: string; onDone: () => void }) {
  const title = data.title.trim();
  const showTitle = title !== '' && !MONTH_DAY.test(title);
  // Closing logs a read, so the opening tap's ghost click must not land here.
  const done = useTapGuard(onDone);
  return (
    <>
      <p className={`text-[11px] font-bold uppercase tracking-widest text-brand flex items-center gap-2 ${showTitle ? 'mb-2' : 'mb-8'}`}>
        <Sparkles size={12} />
        {author}
      </p>
      {showTitle && (
        <h2 className="font-serif text-[28px] sm:text-[32px] font-semibold tracking-tight leading-tight text-[var(--text-primary)] mb-8">{title}</h2>
      )}
      {data.entries.map((entry, i) => (
        <div key={i} className={i > 0 ? 'mt-12 pt-12 border-t border-[var(--border-color)]' : ''}>
          {entry.period && (
            <p className="text-[11px] font-bold uppercase tracking-widest text-brand mb-6">{entry.period === 'morning' ? 'Morning' : 'Evening'}</p>
          )}
          {entry.scripture && (
            <blockquote className="border-l-4 border-brand pl-5 mb-8">
              <p className="font-serif italic text-[19px] sm:text-[20px] leading-[1.7] text-[var(--text-primary)]">&ldquo;{entry.scripture}&rdquo;</p>
              {entry.reference && <cite className="block mt-2 text-sm font-bold text-brand not-italic">— {entry.reference}</cite>}
            </blockquote>
          )}
          <div className="reader-prose font-serif text-[19px] sm:text-[20px] leading-[1.9] text-[var(--text-primary)]">
            {entry.body.map((paragraph, j) => <p key={j} className="mb-[1.1em]">{paragraph}</p>)}
          </div>
        </div>
      ))}
      {/* At the end of the reading, not a permanent bar: the header ✓ already closes. */}
      <button
        onClick={done}
        className="w-full mt-8 min-h-[52px] font-bold uppercase tracking-widest text-[12px] transition-all flex items-center justify-center gap-2 bg-[var(--text-primary)] text-[var(--bg-primary)] rounded-[18px] shadow-sm hover:opacity-90 active:scale-[0.98]"
      >
        Done Reading
        <Check size={16} />
      </button>
    </>
  );
}

/** An in-app devotional. Reading to the end or closing logs it, once it has loaded. */
export default function DevotionalReaderModal({ id, slug, name }: { id: string; slug: string; name: string }) {
  const [attempt, setAttempt] = useState({});
  const load = useLoad(() => getDevotional(slug, getLocalMonthDay()), attempt);
  const close = () => {
    if (load.kind === 'ready') logDevotional(name);
    closeOverlay();
  };

  return (
    <ReaderWindow
      testId="devotional-modal"
      close="done"
      title={name}
      subtitle={load.kind === 'ready' ? devotionalDate(load.data.date) : format(new Date(), LONG_DATE)}
      onClose={close}
    >
      <Scroller onScroll={(el) => { if (load.kind === 'ready' && atScrollEnd(el)) logDevotional(name); }}>
        <Loaded load={load} what={name} onRetry={() => { setAttempt({}); }}>
          {(data) => <Reading data={data} author={getDevotionalAuthor(id) ?? data.author} onDone={close} />}
        </Loaded>
      </Scroller>
    </ReaderWindow>
  );
}
