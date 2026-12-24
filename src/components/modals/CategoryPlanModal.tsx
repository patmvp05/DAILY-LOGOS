import { CATEGORIES, type Book, type Category } from '../../constants';
import { bookKey, DAILY_PROVERB_PART_ID, readingPosition } from '../../lib/plan';
import { toggleBook, useAppState } from '../../state/store';
import { askConfirm } from '../../state/ui';
import { BookTile, type TileState } from '../BookTile';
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
  const pos = prog && readingPosition(prog, completedBooks);
  const books = cat.books.filter((b) => !b.dailyOnly);
  const doneCount = books.filter((b) => completedBooks.has(bookKey(cat.id, b.name))).length;
  return (
    <section>
      <h3 className="display d-section">{cat.name}</h3>
      <p className="text-[15px] font-semibold text-[var(--text-secondary)] mt-1 mb-3">{doneCount} of {books.length} books finished</p>
      <div className="grid grid-cols-2 gap-2.5">
        {books.map((book) => {
          const done = completedBooks.has(bookKey(cat.id, book.name));
          const current = pos && cat.books[pos.bookIndex] === book;
          const open: TileState = current ? 'hot' : 'open';
          return (
            <BookTile key={book.name} name={book.name} state={done ? 'done' : open}
              note={current ? `On chapter ${pos.chapter} of ${book.chapters}` : `${book.chapters} chapters`}
              onPick={() => { confirmToggle(cat, book, done); }} />
          );
        })}
      </div>
      {cat.id === DAILY_PROVERB_PART_ID && <p className="text-[15px] font-medium text-[var(--text-secondary)] mt-3">Proverbs is read daily, one chapter for each day of the month.</p>}
    </section>
  );
}

/** The Full Plan: one part, or every part. Toggling a book asks first. */
export default function CategoryPlanModal({ categoryId }: { categoryId: string }) {
  const parts = CATEGORIES.filter((c) => categoryId === 'all' || c.id === categoryId);
  return (
    <SidePanel title="Full Plan" note="Tap a book to mark it finished or unread">
      <div className="space-y-9">{parts.map((cat) => <Part key={cat.id} cat={cat} />)}</div>
    </SidePanel>
  );
}
