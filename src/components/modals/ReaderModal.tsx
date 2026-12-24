import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ArrowRight, Check, RefreshCw } from 'lucide-react';
import { CATEGORIES_BY_ID, type Book } from '../../constants';
import { getChapterText, refetchChapterText, type ChapterTextResponse } from '../../lib/chapterText';
import { readingPosition } from '../../lib/plan';
import { atScrollEnd, READER_TAIL_CSS, useLoad, type Load } from '../../lib/readerLayout';
import { lastVerseInChapter, verseLabel } from '../../lib/verseLabel';
import { useTapGuard } from '../../hooks/useOverlayDismiss';
import { readNext, useAppState } from '../../state/store';
import { closeOverlay } from '../../state/ui';
import { BigTitle } from '../BigTitle';
import VerseCopyPopup from '../VerseCopyPopup';
import { TextCheckBadge } from '../TextCheck';

// The Bible reader, and the window the daily proverb and the devotional reader
// share with it: full-bleed on a phone, header padded for the status bar.

const CLOSE = {
  reader: { label: 'Close reader', icon: <X size={24} strokeWidth={2.6} /> },
  done: { label: 'Close', icon: <Check size={24} strokeWidth={2.8} /> },
};

interface WindowProps {
  testId: string;
  close: keyof typeof CLOSE;
  title: string;
  /** Set beside the title in huge figures. */
  chapter?: number;
  subtitle: string;
  onClose: () => void;
  children: ReactNode;
}

export function ReaderWindow({ testId, close, title, chapter, subtitle, onClose, children }: WindowProps) {
  // Full-bleed: the ghost click of the opening tap lands inside, so the backdrop
  // and the header button are both guarded.
  const guardedClose = useTapGuard(onClose);
  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={guardedClose} className="fixed inset-0 bg-black/80 backdrop-blur-md z-[500]" />
      <motion.div
        data-testid={testId}
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="fixed inset-0 sm:inset-4 md:inset-x-auto md:inset-y-8 md:left-1/2 md:-translate-x-1/2 md:w-[760px] md:max-w-[calc(100vw-4rem)] bg-[var(--bg-primary)] text-[var(--text-primary)] z-[510] flex flex-col shadow-2xl sm:rounded-[var(--r-card)] overflow-hidden"
      >
        <header className="sf sf-hot rounded-none border-0 px-6 sm:px-10 shrink-0" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)', paddingBottom: '1.25rem' }}>
          <div className="flex justify-between items-center gap-3 -mr-3">
            <p className="text-[15px] font-bold sf-mut truncate">{subtitle}</p>
            <button onClick={guardedClose} aria-label={CLOSE[close].label} className="w-12 h-12 flex items-center justify-center shrink-0 active:scale-90 transition-transform">
              {CLOSE[close].icon}
            </button>
          </div>
          <h2>{chapter === undefined ? <span className="display d-section block text-balance">{title}</span> : <BigTitle name={title} number={chapter} />}</h2>
        </header>
        {children}
      </motion.div>
    </>
  );
}

interface ScrollerProps {
  onScroll: (el: HTMLDivElement) => void;
  scrollRef?: RefObject<HTMLDivElement | null>;
  /** Bottom padding: clears the home indicator (and, in the reader, the action bar). */
  tail?: string;
  children: ReactNode;
}

/** The reader's centered text column. */
export function Scroller({ onScroll, scrollRef, tail = 'calc(2.5rem + env(safe-area-inset-bottom, 0px))', children }: ScrollerProps) {
  return (
    <div ref={scrollRef} onScroll={(e) => { onScroll(e.currentTarget); }} className="flex-1 overflow-y-auto ios-scroll bg-[var(--bg-primary)]">
      <div className="px-6 sm:px-10 pt-6 sm:pt-9 max-w-[680px] mx-auto" style={{ paddingBottom: tail }}>
        {children}
      </div>
    </div>
  );
}

interface LoadedProps<T> {
  load: Load<T>;
  what: string;
  onRetry: () => void;
  children: (data: T) => ReactNode;
}

export function Loaded<T>({ load, what, onRetry, children }: LoadedProps<T>) {
  switch (load.kind) {
    case 'loading':
      return (
        <div className="py-24 flex flex-col items-center justify-center text-center">
          <div className="w-12 h-12 border-4 border-accent border-t-transparent rounded-full mb-4 animate-spin" />
          <p className="text-[16px] font-bold text-[var(--text-secondary)]">Loading…</p>
        </div>
      );
    case 'error':
      return (
        <div className="py-24 flex flex-col items-center justify-center text-center gap-4">
          <p className="text-[17px] font-medium text-[var(--text-secondary)] max-w-xs">
            We couldn&apos;t load {what} right now. Check your connection and try again.
          </p>
          <button onClick={onRetry} className="btn">
            <RefreshCw size={18} />
            Try again
          </button>
        </div>
      );
    case 'ready':
      return children(load.data);
  }
}

interface ChapterTextProps {
  bookName: string;
  chapter: number;
  chapters: number;
  data: ChapterTextResponse;
  /** "Download again" on a chapter that failed its text check: skips every saved copy. */
  onRefetch: () => void;
}

/** Translation (a KJV fallback says so) with the verse range, text check, verses. */
export function ChapterText({ bookName, chapter, chapters, data, onRefetch }: ChapterTextProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const last = lastVerseInChapter(data.verses);
  return (
    <>
      <p className="text-[17px] font-bold">
        {data.translationName}{last !== null && <span className="text-[var(--text-secondary)]">, verses 1–{last}</span>}
      </p>
      <TextCheckBadge check={data._check} onRetry={onRefetch} />
      <div className="reader-prose font-serif text-[20px] sm:text-[21px] leading-[1.65]">
        {data.verses.map((v) => (
          <div key={v.verse} className="mb-[0.85em]">
            <button
              type="button"
              onClick={() => { setPicked(v.verse); }}
              className="font-sans text-[13px] font-bold align-super leading-none mr-1.5 px-1 -mx-1 py-2 -my-2 text-accent tabular-nums select-none"
            >
              {verseLabel(v)}
            </button>
            {v.text}
          </div>
        ))}
      </div>
      <AnimatePresence>
        {picked !== null && (
          <VerseCopyPopup
            anchor={picked}
            verses={data.verses}
            bookName={bookName}
            chapter={chapter}
            chapters={chapters}
            versionId={data.translationId}
            onClose={() => { setPicked(null); }}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/** One chapter. Keyed by chapter, so scroll position, selection and the bar reset with it. */
function ChapterPane({ categoryId, book, chapter, version }: { categoryId: string; book: Book; chapter: number; version: string }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState({ fresh: false });
  const load = useLoad(() => (attempt.fresh ? refetchChapterText : getChapterText)(book.name, chapter, version), attempt);
  // The bar appears once the chapter has been read to the end (at once if it fits).
  // Only a loaded chapter counts: the spinner always fits.
  const [atEnd, setAtEnd] = useState(false);
  const ready = load.kind === 'ready';
  useEffect(() => {
    if (!ready) return;
    const raf = requestAnimationFrame(() => { if (scrollRef.current && atScrollEnd(scrollRef.current)) setAtEnd(true); });
    return () => { cancelAnimationFrame(raf); };
  }, [ready]);
  const next = useTapGuard(() => { readNext(categoryId); });

  return (
    <>
      <Scroller scrollRef={scrollRef} onScroll={(el) => { if (ready && atScrollEnd(el)) setAtEnd(true); }} tail={READER_TAIL_CSS}>
        <Loaded load={load} what={`${book.name} ${chapter}`} onRetry={() => { setAttempt({ fresh: false }); }}>
          {(data) => (
            <ChapterText bookName={book.name} chapter={chapter} chapters={book.chapters} data={data} onRefetch={() => { setAttempt({ fresh: true }); }} />
          )}
        </Loaded>
      </Scroller>
      {/* Absent while reading: a permanent bar spent ~100px of a phone screen. No exit
          animation: it would keep the scroller short through the next chapter's measure. */}
      {ready && atEnd && (
        <motion.div
          key="reader-action-bar"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="px-5 sm:px-10 py-4 sm:py-5 bg-[var(--bg-primary)] shrink-0"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
        >
          <button
            onClick={next}
            className="btn w-full text-[18px]"
          >
            {chapter < book.chapters ? <>Next chapter <ArrowRight size={20} strokeWidth={2.6} /></> : <>Finish {book.name} <Check size={20} strokeWidth={2.8} /></>}
          </button>
        </motion.div>
      )}
    </>
  );
}

export default function ReaderModal({ categoryId }: { categoryId: string }) {
  const { progress, completedBooks, settings } = useAppState();
  const category = CATEGORIES_BY_ID.get(categoryId);
  const prog = progress.find((p) => p.categoryId === categoryId);
  const at = prog && readingPosition(prog, completedBooks);
  if (!category || !at) return null;
  const book = category.books[at.bookIndex];
  return (
    <ReaderWindow testId="reader-modal" close="reader" title={book.name} chapter={at.chapter} subtitle={category.name} onClose={closeOverlay}>
      <ChapterPane key={`${book.name}|${at.chapter}|${settings.bibleVersion}`} categoryId={categoryId} book={book} chapter={at.chapter} version={settings.bibleVersion} />
    </ReaderWindow>
  );
}
