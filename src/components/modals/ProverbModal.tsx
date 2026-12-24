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
    <ReaderWindow testId="proverb-modal" close="done" title="Proverbs" chapter={chapter} subtitle={format(new Date(), 'EEEE, MMMM d')} onClose={closeOverlay}>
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
                className="btn w-full mt-6 text-[18px]"
              >
                <Check size={20} strokeWidth={2.8} />
                Done reading
              </button>
            </>
          )}
        </Loaded>
      </Scroller>
    </ReaderWindow>
  );
}
