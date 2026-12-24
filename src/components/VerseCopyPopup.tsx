import { Fragment, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronUp, ChevronDown, X, Copy } from 'lucide-react';
import { BOOK_ABBREVIATIONS } from '../constants';
import { getChapterText, type ChapterVerse } from '../lib/chapterText';
import { copyText, entriesFrom, rangeReference, verseLabel } from '../lib/verseLabel';
import { useTapGuard } from '../hooks/useOverlayDismiss';
import { showToast } from '../state/ui';

interface Props {
  anchor: number;
  verses: ChapterVerse[];
  bookName: string;
  chapter: number;
  chapters: number;
  versionId: string;
  onClose: () => void;
}

const ROUND = 'btn btn-quiet btn-round w-[52px]';

/** Copy a verse range. A combined passage is one entry, so a step never splits it. */
export default function VerseCopyPopup({ anchor, verses, bookName, chapter, chapters, versionId, onClose }: Props) {
  // Opened by tapping a verse number: the ghost click of that tap lands on this sheet.
  const close = useTapGuard(onClose);
  const [entries, setEntries] = useState(() => entriesFrom(chapter, verses, anchor));
  const [count, setCount] = useState(1);
  const [loading, setLoading] = useState(false);
  const selected = entries.slice(0, count);
  const loadedTo = entries.at(-1)?.chapter ?? chapter;
  const atBookEnd = count === entries.length && loadedTo >= chapters;

  const expand = async () => {
    if (count < entries.length) {
      setCount(count + 1);
      return;
    }
    setLoading(true);
    try {
      const next = loadedTo + 1;
      const more = await getChapterText(bookName, next, versionId);
      setEntries([...entries, ...entriesFrom(next, more.verses, 0)]);
      setCount(count + 1);
    } catch {
      showToast("Couldn't load next chapter", 'error');
    }
    setLoading(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyText(bookName, selected, versionId));
      showToast('Copied!');
      onClose();
    } catch {
      showToast('Could not copy to clipboard', 'error');
    }
  };

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} className="absolute inset-0 bg-black/40 z-[10]" />
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className="absolute bottom-0 left-0 right-0 z-[20] bg-[var(--bg-primary)] rounded-t-[var(--r-card)] shadow-2xl flex flex-col"
        style={{ maxHeight: '65vh', paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-2 shrink-0">
          <p className="text-[18px] font-bold">
            {rangeReference(BOOK_ABBREVIATIONS[bookName] ?? bookName, selected)} <span className="text-[var(--text-secondary)]">{versionId.toUpperCase()}</span>
          </p>
          <button onClick={close} aria-label="Close verse copy" className="w-11 h-11 -mr-2 flex items-center justify-center">
            <X size={22} strokeWidth={2.6} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto ios-scroll px-5 min-h-0 font-serif text-[18px] leading-[1.6] pb-2">
          {selected.map(({ chapter: ch, v }, i) => (
            <Fragment key={`${ch}-${v.verse}`}>
              {i > 0 && ch !== selected[i - 1].chapter && (
                <p className="font-sans text-[16px] font-bold mt-3 mb-1">{bookName} {ch}</p>
              )}
              <span className="font-sans text-[12px] font-bold align-super leading-none mr-1 text-accent tabular-nums">{verseLabel(v)}</span>
              {v.text}{' '}
            </Fragment>
          ))}
        </div>

        <div className="px-5 pt-3 pb-2 shrink-0 flex items-center gap-3">
          <button onClick={() => { setCount(count - 1); }} disabled={count === 1} aria-label="Contract verse range" className={ROUND}>
            <ChevronUp size={22} />
          </button>
          <button onClick={() => void expand()} disabled={atBookEnd || loading} aria-label="Expand verse range" className={ROUND}>
            {loading ? <div className="w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin" /> : <ChevronDown size={22} />}
          </button>
          <button onClick={() => void copy()} className="btn flex-1">
            <Copy size={18} />
            Copy {selected.length} verse{selected.length === 1 ? '' : 's'}
          </button>
        </div>
      </motion.div>
    </>
  );
}
