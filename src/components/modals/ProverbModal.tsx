import { Check } from 'lucide-react';
import { format } from 'date-fns';
import type { ProverbResponse } from '../../lib/proverbCache';
import { atScrollEnd, type Load } from '../../lib/readerLayout';
import { useProverb } from '../../hooks/useProverb';
import { useTapGuard } from '../../hooks/useOverlayDismiss';
import { logProverb, useAppState } from '../../state/store';
import { closeOverlay } from '../../state/ui';
import { ChapterText, Loaded, ReaderWindow, Scroller } from './ReaderModal';

function proverbLoad(fetching: boolean, data: ProverbResponse | null): Load<ProverbResponse> {
  if (fetching) return { kind: 'loading' };
  return data ? { kind: 'ready', data } : { kind: 'error' };
}

/** Today's chapter of Proverbs. Reading to the end or "Done reading" logs it; the header ✓ only closes. */
export default function ProverbModal() {
  const { settings } = useAppState();
  const chapter = new Date().getDate();
  const { proverbContent, isFetchingProverb, reloadProverb } = useProverb(chapter, settings.bibleVersion);
  const load = proverbLoad(isFetchingProverb, proverbContent);
  const finish = useTapGuard(() => { logProverb(chapter); closeOverlay(); });

  return (
    <ReaderWindow testId="proverb-modal" close="done" title={`Proverbs ${chapter}`} subtitle={format(new Date(), 'EEEE, MMMM do')} onClose={closeOverlay}>
      <Scroller onScroll={(el) => { if (load.kind === 'ready' && atScrollEnd(el)) logProverb(chapter); }}>
        <Loaded load={load} what={`Proverbs ${chapter}`} onRetry={reloadProverb}>
          {(p) => (
            <>
              <ChapterText
                bookName="Proverbs"
                chapter={chapter}
                chapters={31}
                data={{ reference: p.reference, verses: p.verses, translationId: p.translation_id, translationName: p.translation_name, _check: p.check }}
                onRefetch={reloadProverb}
              />
              <button
                onClick={finish}
                className="mt-10 w-full p-4 font-bold uppercase tracking-widest text-[12px] flex items-center justify-center gap-2 rounded-[16px] bg-[var(--text-primary)] text-[var(--bg-primary)] shadow-sm hover:opacity-90 active:scale-[0.98] transition-all"
              >
                <Check size={16} />
                Done reading
              </button>
            </>
          )}
        </Loaded>
      </Scroller>
    </ReaderWindow>
  );
}
