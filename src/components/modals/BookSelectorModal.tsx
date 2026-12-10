import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { CATEGORIES_BY_ID } from '../../constants';
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery';
import { useTapGuard } from '../../hooks/useOverlayDismiss';
import { bookKey } from '../../lib/plan';
import { cn } from '../../lib/utils';
import { jumpToBook, useAppState } from '../../state/store';
import { closeOverlay } from '../../state/ui';

type Tile = { kind: 'done' } | { kind: 'current'; chapter: number } | { kind: 'open'; resumeAt: number | undefined; chapters: number };

const TILE_CLASS: Record<Tile['kind'], string> = {
  done: 'bg-zinc-100 dark:bg-zinc-900/70 border-[var(--audible-border)] text-zinc-400 dark:text-zinc-500 cursor-not-allowed opacity-75',
  current: 'border-brand bg-brand/5 text-brand font-black',
  open: 'bg-white dark:bg-[#1A1A1A] border-[var(--audible-border)] hover:border-brand text-[var(--audible-text-primary)] active:scale-[0.97]',
};

function tileLabel(tile: Tile): string {
  switch (tile.kind) {
    case 'done': return 'Finished';
    case 'current': return `Current · Ch. ${tile.chapter}`;
    case 'open': return tile.resumeAt && tile.resumeAt > 1 ? `Resume Ch. ${tile.resumeAt}` : `${tile.chapters} CH.`;
  }
}

function BookTile({ name, n, tile, onPick }: { name: string; n: number; tile: Tile; onPick: () => void }) {
  return (
    <button
      type="button"
      disabled={tile.kind === 'done'}
      onClick={onPick}
      className={cn('w-full p-4 sm:p-5 border text-left transition-all flex flex-col justify-between h-28 sm:h-32 rounded-2xl shadow-sm', TILE_CLASS[tile.kind])}
    >
      <div className="space-y-1 w-full">
        <div className="flex items-center justify-between gap-1">
          <p className={cn('text-[9px] font-black uppercase tracking-[0.12em]', tile.kind === 'current' ? 'opacity-70' : 'text-zinc-400 dark:text-zinc-500')}>
            Book {n}
          </p>
          {tile.kind === 'done' && (
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-brand/15 text-brand"><Check size={12} strokeWidth={3} /></span>
          )}
        </div>
        <h4 className="font-black uppercase tracking-tight text-xs sm:text-sm leading-tight line-clamp-2">{name}</h4>
      </div>
      <p className="text-[10px] font-bold opacity-50 uppercase tracking-widest tabular-nums">{tileLabel(tile)}</p>
    </button>
  );
}

/** Pick the book a part reads next. Finished books can't be picked. */
export default function BookSelectorModal({ categoryId }: { categoryId: string }) {
  const { progress, completedBooks } = useAppState();
  const reduced = usePrefersReducedMotion();
  const guardedClose = useTapGuard(closeOverlay);
  const cat = CATEGORIES_BY_ID.get(categoryId);
  const prog = progress.find((p) => p.categoryId === categoryId);
  if (!cat || !prog) return null;

  const tileFor = (i: number): Tile => {
    const book = cat.books[i];
    if (completedBooks.has(bookKey(categoryId, book.name))) return { kind: 'done' };
    if (i === prog.bookIndex) return { kind: 'current', chapter: prog.chapter };
    return { kind: 'open', resumeAt: prog.partialChapters[book.name], chapters: book.chapters };
  };
  const planBooks = cat.books.map((book, i) => ({ book, i })).filter(({ book }) => !book.dailyOnly);

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={guardedClose} className="fixed inset-0 bg-black/40 backdrop-blur-md sm:backdrop-blur-xl z-[200]" />
      <motion.div
        initial={reduced ? { opacity: 0 } : { y: '100%' }}
        animate={reduced ? { opacity: 1 } : { y: 0 }}
        exit={reduced ? { opacity: 0 } : { y: '100%' }}
        transition={reduced ? { duration: 0.2 } : { type: 'spring', stiffness: 380, damping: 30, mass: 0.8 }}
        className="fixed bottom-0 left-0 right-0 bg-[var(--audible-nav)] z-[210] p-6 sm:p-10 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col border-t border-black/5 dark:border-white/5 shadow-2xl max-h-[85vh] sm:max-h-[80vh] rounded-t-[2rem] sm:rounded-t-[2.5rem]"
      >
        <div className="flex justify-between items-center mb-6 sm:mb-10 shrink-0">
          <div>
            <p className="text-[10px] uppercase font-black tracking-[0.12em] text-[var(--audible-text-secondary)] mb-1">Select Next Destination</p>
            <h3 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-[var(--audible-text-primary)]">{cat.name}</h3>
          </div>
          <button onClick={guardedClose} aria-label="Close" className="text-zinc-400 hover:text-black dark:hover:text-white p-3 min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors">
            <Check size={28} />
          </button>
        </div>
        <div className="overflow-y-auto ios-scroll grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 pr-1">
          {planBooks.map(({ book, i }, n) => (
            <BookTile key={book.name} name={book.name} n={n + 1} tile={tileFor(i)} onPick={() => { jumpToBook(categoryId, i); closeOverlay(); }} />
          ))}
        </div>
      </motion.div>
    </>
  );
}
