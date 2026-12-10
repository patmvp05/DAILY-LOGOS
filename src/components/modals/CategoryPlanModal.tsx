import { Check } from 'lucide-react';
import { CATEGORIES, CATEGORIES_BY_ID, type Book, type Category } from '../../constants';
import { bookKey, DAILY_PROVERB_PART_ID } from '../../lib/plan';
import { cn } from '../../lib/utils';
import { toggleBook, useAppState } from '../../state/store';
import { askConfirm } from '../../state/ui';
import { SidePanel } from '../SidePanel';

function confirmToggle(cat: Category, book: Book, done: boolean) {
  askConfirm({
    title: done ? `Mark ${book.name} unread?` : `Mark ${book.name} finished?`,
    message: done
      ? 'It goes back into the plan, on every device.'
      : `It counts as read and the ${cat.name} part moves past it, on every device.`,
    confirmLabel: done ? 'Mark unread' : 'Mark finished',
    tone: 'info',
    onConfirm: () => { toggleBook(cat.id, book.name); },
  });
}

function Part({ cat }: { cat: Category }) {
  const { progress, completedBooks } = useAppState();
  const prog = progress.find((p) => p.categoryId === cat.id);
  const current = prog && cat.books[prog.bookIndex].name;
  return (
    <div className="relative pl-8 border-l-2 border-[var(--border-color)] py-2">
      <div className="absolute -left-[5px] top-4 w-2 h-2 rounded-full bg-[var(--text-secondary)]" />
      <span className="text-[11px] uppercase font-bold tracking-widest text-[var(--text-secondary)]">Section {CATEGORIES.indexOf(cat) + 1}</span>
      <h4 className="text-xl sm:text-2xl font-bold tracking-tight mb-4 text-[var(--text-primary)]">{cat.name}</h4>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2">
        {cat.books.filter((b) => !b.dailyOnly).map((book) => {
          const done = completedBooks.has(bookKey(cat.id, book.name));
          return (
            <button
              key={book.name}
              onClick={() => { confirmToggle(cat, book, done); }}
              className="flex justify-between items-baseline group/book text-left p-2 -m-2 transition-all rounded-lg min-h-[36px] hover:bg-[var(--bg-secondary)] active:scale-[0.98]"
            >
              <span className={cn(
                'flex items-center gap-2 text-sm font-bold uppercase tracking-tight',
                book.name === current ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
                done && 'text-brand line-through opacity-40',
              )}>
                {done && <Check size={12} className="text-brand" strokeWidth={4} />}
                {book.name}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)] group-hover/book:text-[var(--text-primary)]">
                {book.chapters} CH.
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The Full Plan: one part, or every part. Toggling a book asks first. */
export default function CategoryPlanModal({ categoryId }: { categoryId: string }) {
  const parts = CATEGORIES.filter((c) => categoryId === 'all' || c.id === categoryId);
  return (
    <SidePanel eyebrow="Full Plan" title={categoryId === 'all' ? 'Plan Breakdown' : CATEGORIES_BY_ID.get(categoryId)?.name}>
      <div className="space-y-12">
        {parts.map((cat) => <Part key={cat.id} cat={cat} />)}
        {parts.some((c) => c.id === DAILY_PROVERB_PART_ID) && (
          <div className="relative pl-8 border-l-2 border-[var(--border-color)] py-2">
            <div className="absolute -left-[5px] top-4 w-2 h-2 rounded-full bg-brand" />
            <span className="text-[11px] uppercase font-bold tracking-widest text-[var(--text-secondary)]">Daily Rhythm</span>
            <p className="text-sm font-bold tracking-tight mt-1 text-[var(--text-primary)]">Proverbs, read daily (31 chapters)</p>
          </div>
        )}
      </div>
    </SidePanel>
  );
}
