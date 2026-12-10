import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BookOpen, X, ArrowRight, Check, RefreshCw, Sparkles } from 'lucide-react';
import { CATEGORIES_BY_ID, type Book } from '../../constants';
import { getChapterText, refetchChapterText, type ChapterTextResponse } from '../../lib/chapterText';
import { readingPosition } from '../../lib/plan';
import { atScrollEnd, READER_TAIL_CSS, useLoad, type Load } from '../../lib/readerLayout';
import { lastVerseInChapter, verseLabel } from '../../lib/verseLabel';
import { useTapGuard } from '../../hooks/useOverlayDismiss';
import { readNext, useAppState } from '../../state/store';
import { closeOverlay } from '../../state/ui';
import VerseCopyPopup from '../VerseCopyPopup';
import { TextCheckBadge } from '../TextCheck';

// The Bible reader, and the window the daily proverb and the devotional reader
// share with it: full-bleed on a phone, header padded for the status bar.

const CLOSE = {
  reader: { label: 'Close reader', icon: <X size={20} />, tone: 'bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)]' },
  done: { label: 'Done reading', icon: <Check size={20} />, tone: 'bg-[var(--text-primary)] text-[var(--bg-primary)]' },
};

interface WindowProps {
  testId: string;
  close: keyof typeof CLOSE;
  title: string;
  subtitle: string;
  onClose: () => void;
  children: ReactNode;
}

export function ReaderWindow({ testId, close, title, subtitle, onClose, children }: WindowProps) {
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
        className="fixed inset-0 sm:inset-4 md:inset-x-auto md:inset-y-8 md:left-1/2 md:-translate-x-1/2 md:w-[760px] md:max-w-[calc(100vw-4rem)] bg-[var(--bg-primary)] z-[510] flex flex-col border border-[var(--border-color)] shadow-2xl sm:rounded-[24px] overflow-hidden"
      >
        <div
          className="flex justify-between items-center gap-3 px-5 sm:px-8 border-b border-[var(--border-color)] shrink-0"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)', paddingBottom: '1.25rem' }}
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center text-white bg-brand shadow-sm shrink-0">
              <BookOpen size={22} />
            </div>
            <div className="min-w-0">
              <h3 className="text-xl sm:text-2xl font-bold uppercase tracking-tighter leading-tight text-[var(--text-primary)]">{title}</h3>
              <p className="text-[11px] text-[var(--text-secondary)] font-bold uppercase tracking-widest truncate">{subtitle}</p>
            </div>
          </div>
          <button
            onClick={guardedClose}
            aria-label={CLOSE[close].label}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:scale-105 transition-transform shrink-0 ${CLOSE[close].tone}`}
          >
            {CLOSE[close].icon}
          </button>
        </div>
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
      <div className="px-6 sm:px-12 pt-8 sm:pt-12 max-w-[680px] mx-auto" style={{ paddingBottom: tail }}>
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
          <div className="w-12 h-12 border-4 border-brand border-t-transparent rounded-full mb-4 animate-spin" />
          <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">Opening the scroll...</p>
        </div>
      );
    case 'error':
      return (
        <div className="py-24 flex flex-col items-center justify-center text-center gap-4">
          <p className="text-sm font-medium text-[var(--text-secondary)] max-w-xs">
            We couldn&apos;t load {what} right now. Check your connection and try again.
          </p>
          <button onClick={onRetry} className="flex items-center gap-2 px-5 py-3 rounded-full bg-[var(--text-primary)] text-[var(--bg-primary)] font-bold uppercase tracking-widest text-[11px] active:scale-95 transition-transform">
            <RefreshCw size={14} />
            Retry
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

/** Translation (a KJV fallback says so), title with its verse range, text check, verses. */
export function ChapterText({ bookName, chapter, chapters, data, onRefetch }: ChapterTextProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const last = lastVerseInChapter(data.verses);
  return (
    <>
      <p className="text-[11px] font-bold uppercase tracking-widest text-brand mb-2 flex items-center gap-2">
        <Sparkles size={12} />
        {data.translationName}
      </p>
      <h2 className="font-serif text-[28px] sm:text-[32px] font-semibold tracking-tight text-[var(--text-primary)] mb-8">
        {bookName} {chapter}
        {last !== null && <span className="text-[var(--text-secondary)] font-normal">:1–{last}</span>}
      </h2>
      <TextCheckBadge check={data._check} onRetry={onRefetch} />
      <div className="reader-prose font-serif text-[19px] sm:text-[20px] leading-[1.9] text-[var(--text-primary)]">
        {data.verses.map((v) => (
          <div key={v.verse} className="mb-[1.1em]">
            <button
              type="button"
              onClick={() => { setPicked(v.verse); }}
              className="text-[12px] font-bold align-super mr-1.5 text-brand/70 tabular-nums select-none cursor-pointer hover:text-brand active:scale-110 transition-all inline"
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
          className="px-5 sm:px-8 py-4 sm:py-5 border-t border-[var(--border-color)] bg-[var(--bg-primary)] shrink-0"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
        >
          <button
            onClick={next}
            className="w-full min-h-[52px] font-bold uppercase tracking-widest text-[12px] transition-all flex items-center justify-center gap-2 bg-[var(--text-primary)] text-[var(--bg-primary)] rounded-[18px] shadow-sm hover:opacity-90 active:scale-[0.98]"
          >
            {chapter < book.chapters ? <>Next Chapter <ArrowRight size={16} /></> : <>Finish {book.name} <Check size={16} /></>}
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
    <ReaderWindow testId="reader-modal" close="reader" title={`${book.name} ${at.chapter}`} subtitle={category.name} onClose={closeOverlay}>
      <ChapterPane key={`${book.name}|${at.chapter}|${settings.bibleVersion}`} categoryId={categoryId} book={book} chapter={at.chapter} version={settings.bibleVersion} />
    </ReaderWindow>
  );
}
