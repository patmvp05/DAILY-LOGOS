import { useState } from 'react';
import { Check } from 'lucide-react';
import { format, parse, isValid } from 'date-fns';
import { getDevotional, type DevotionalContent } from '../../lib/devotionalContent';
import { getDevotionalAuthor, getLocalMonthDay } from '../../lib/devotionalCatalog';
import { atScrollEnd, useLoad } from '../../lib/readerLayout';
import { useTapGuard } from '../../hooks/useOverlayDismiss';
import { logDevotional } from '../../state/store';
import { closeOverlay } from '../../state/ui';
import { Loaded, ReaderWindow, Scroller } from './ReaderModal';

const LONG_DATE = 'EEEE, MMMM d';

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
  return isValid(leap) ? format(leap, 'MMMM d') : format(now, LONG_DATE);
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
      {showTitle && <h3 className="display d-section text-balance mb-2">{title}</h3>}
      <p className="text-[16px] font-bold text-[var(--text-secondary)] mb-7">{author}</p>
      {data.entries.map((entry, i) => (
        <div key={i} className={i > 0 ? 'mt-10 pt-9 border-t-2 border-[var(--border-color)]' : ''}>
          {entry.period && (
            <p className="display d-section mb-4">{entry.period === 'morning' ? 'Morning' : 'Evening'}</p>
          )}
          {entry.scripture && (
            <blockquote className="sf p-5 mb-7">
              <p className="font-serif text-[20px] leading-[1.55]">&ldquo;{entry.scripture}&rdquo;</p>
              {entry.reference && <cite className="block mt-3 text-[16px] font-bold not-italic sf-mut">{entry.reference}</cite>}
            </blockquote>
          )}
          <div className="reader-prose font-serif text-[20px] sm:text-[21px] leading-[1.65]">
            {entry.body.map((paragraph, j) => <p key={j} className="mb-[0.85em]">{paragraph}</p>)}
          </div>
        </div>
      ))}
      {/* At the end of the reading, not a permanent bar: the header ✓ already closes. */}
      <button
        onClick={done}
        className="btn w-full mt-6 text-[18px]"
      >
        <Check size={20} strokeWidth={2.8} />
        Done reading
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
