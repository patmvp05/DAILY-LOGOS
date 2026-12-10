import { motion } from 'motion/react';
import { Check, RotateCcw, Sparkles, X } from 'lucide-react';
import { CATEGORIES_BY_ID, type Book } from '../../constants';
import { bookKey } from '../../lib/plan';
import { cn } from '../../lib/utils';
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery';
import { useTapGuard } from '../../hooks/useOverlayDismiss';
import { jumpToBook, undoFinish, useAppState } from '../../state/store';
import { closeOverlay, type Overlay } from '../../state/ui';

type Props = Extract<Overlay, { kind: 'bookFinished' }>;
type CardState = 'finished' | 'next' | 'open';

const CARD: Record<CardState, string> = {
  finished: 'bg-zinc-100 dark:bg-zinc-900/70 border-[var(--audible-border)] text-zinc-400 dark:text-zinc-500 cursor-not-allowed opacity-75',
  next: 'border-brand bg-brand/10 text-brand font-black',
  open: 'bg-white dark:bg-[#1A1A1A] border-[var(--audible-border)] hover:border-brand text-[var(--audible-text-primary)]',
};

function note(state: CardState, book: Book, resumeAt: number | undefined): string {
  switch (state) {
    case 'finished': return 'Finished';
    case 'next': return 'Recommended';
    case 'open': return resumeAt && resumeAt > 1 ? `Resume Ch. ${resumeAt}` : `${book.chapters} CH.`;
  }
}

interface CardProps {
  n: number;
  book: Book;
  state: CardState;
  resumeAt: number | undefined;
  onPick: () => void;
}

function BookCard({ n, book, state, resumeAt, onPick }: CardProps) {
  // The sheet opens from a + or Next tap; its ghost click must not pick a book.
  const pick = useTapGuard(onPick);
  return (
    <button
      type="button"
      disabled={state === 'finished'}
      onClick={pick}
      className={cn('w-full p-4 border text-left transition-all flex flex-col justify-between min-h-[6.5rem] rounded-2xl shadow-sm active:scale-[0.97]', CARD[state])}
    >
      <div className="space-y-1 w-full">
        <div className="flex items-center justify-between gap-1">
          <p className={cn('text-[9px] font-black uppercase tracking-[0.12em]', state === 'next' ? 'text-brand' : 'text-zinc-400 dark:text-zinc-500')}>Book {n}</p>
          {state === 'finished' && (
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-brand/15 text-brand"><Check size={12} strokeWidth={3} /></span>
          )}
        </div>
        <h4 className="font-black uppercase tracking-tight text-xs sm:text-sm leading-tight line-clamp-2">{book.name}</h4>
      </div>
      <p className="mt-2 text-[10px] font-bold opacity-60 uppercase tracking-widest tabular-nums">{note(state, book, resumeAt)}</p>
    </button>
  );
}

const SLIDE = { initial: { y: '100%' }, animate: { y: 0 }, exit: { y: '100%' }, transition: { type: 'spring' as const, stiffness: 380, damping: 30, mass: 0.8 } };
const FADE = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.2 } };

/** "You finished X. Up next: Y (recommended)." Opened by readNext, in place of the reader. */
export default function BookFinishedModal({ overlay }: { overlay: Props }) {
  const { progress, completedBooks } = useAppState();
  const motionProps = usePrefersReducedMotion() ? FADE : SLIDE;
  const close = useTapGuard(closeOverlay);
  const undo = useTapGuard(() => { undoFinish(overlay); closeOverlay(); });
  const category = CATEGORIES_BY_ID.get(overlay.categoryId);
  if (!category) return null;
  const finished = category.books[overlay.bookIndex].name;
  const next = overlay.nextBookIndex === null ? null : category.books[overlay.nextBookIndex].name;
  const partials = progress.find((p) => p.categoryId === category.id)?.partialChapters ?? {};
  const stateOf = (book: Book, i: number): CardState => {
    if (completedBooks.has(bookKey(category.id, book.name))) return 'finished';
    return i === overlay.nextBookIndex ? 'next' : 'open';
  };
  const planBooks = category.books.map((book, i) => ({ book, i })).filter(({ book }) => !book.dailyOnly);
  const primary = 'w-full rounded-2xl bg-brand text-white font-black uppercase tracking-widest text-[11px] flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all';

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} className="fixed inset-0 bg-black/50 backdrop-blur-md z-[520]" />
      <motion.div
        data-testid="book-finished-modal"
        {...motionProps}
        className="fixed bottom-0 left-0 right-0 bg-[var(--audible-nav)] z-[530] p-6 sm:p-10 flex flex-col border-t border-black/5 dark:border-white/5 shadow-2xl max-h-[88vh] sm:max-h-[82vh] rounded-t-[2rem] sm:rounded-t-[2.5rem]"
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="flex justify-between items-start gap-4 mb-5 sm:mb-6 shrink-0">
          <div className="min-w-0">
            <p className="text-[10px] uppercase font-black tracking-[0.14em] text-brand mb-1.5 flex items-center gap-1.5">
              <Sparkles size={12} />
              Book Finished · {category.name}
            </p>
            <h3 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--audible-text-primary)] leading-snug">
              You finished {finished}. {next ? `Up next: ${next} (recommended).` : `${category.name} is 100% complete!`}
            </h3>
          </div>
          <button onClick={close} aria-label="Close book finished sheet" className="text-zinc-400 hover:text-black dark:hover:text-white p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors shrink-0 active:scale-90">
            <X size={22} />
          </button>
        </div>

        {next && (
          <button type="button" onClick={close} className={cn(primary, 'mb-5 shrink-0 min-h-[50px] px-5 py-3.5')}>
            <Check size={16} strokeWidth={3} />
            Continue with {next} (Recommended)
          </button>
        )}

        <p className="text-[10px] uppercase font-black tracking-[0.12em] text-[var(--audible-text-secondary)] mb-3 shrink-0">
          {next ? 'Or Choose Another Unread Book' : 'Books in This Part'}
        </p>
        <div className="overflow-y-auto ios-scroll grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pr-1 mb-5">
          {planBooks.map(({ book, i }, n) => (
            <BookCard
              key={book.name}
              n={n + 1}
              book={book}
              state={stateOf(book, i)}
              resumeAt={partials[book.name]}
              onPick={() => { jumpToBook(category.id, i); closeOverlay(); }}
            />
          ))}
        </div>

        <div className="pt-3 border-t border-[var(--audible-border)] flex flex-col sm:flex-row gap-2.5 shrink-0">
          <button type="button" onClick={undo} className="w-full min-h-[46px] px-4 py-3 rounded-xl border border-[var(--audible-border)] bg-white dark:bg-[#1A1A1A] text-[var(--audible-text-primary)] font-bold uppercase tracking-widest text-[11px] flex items-center justify-center gap-2 hover:border-brand active:scale-[0.98] transition-all">
            <RotateCcw size={14} />
            Undo, I&apos;m not done with {finished}
          </button>
          {!next && (
            <button type="button" onClick={close} className={cn(primary, 'min-h-[46px] px-4 py-3 rounded-xl')}>Done</button>
          )}
        </div>
      </motion.div>
    </>
  );
}
