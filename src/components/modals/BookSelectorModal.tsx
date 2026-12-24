import { CATEGORIES_BY_ID } from '../../constants';
import { bookKey, openNote } from '../../lib/plan';
import { jumpToBook, useAppState } from '../../state/store';
import { closeOverlay } from '../../state/ui';
import { BookTile, type TileState } from '../BookTile';
import { Sheet } from '../SidePanel';

/** Pick the book a part reads next. Finished books can't be picked. */
export default function BookSelectorModal({ categoryId }: { categoryId: string }) {
  const { progress, completedBooks } = useAppState();
  const cat = CATEGORIES_BY_ID.get(categoryId);
  const prog = progress.find((p) => p.categoryId === categoryId);
  if (!cat || !prog) return null;

  const tile = (i: number): { state: TileState; note: string } => {
    const book = cat.books[i];
    if (completedBooks.has(bookKey(categoryId, book.name))) return { state: 'done', note: 'Finished' };
    if (i === prog.bookIndex) return { state: 'hot', note: `Now on chapter ${prog.chapter}` };
    return { state: 'open', note: openNote(book.chapters, prog.partialChapters[book.name]) };
  };

  return (
    <Sheet title={cat.name} note="Choose the book to read next">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
        {cat.books.map((book, i) => !book.dailyOnly && (
          <BookTile key={book.name} name={book.name} {...tile(i)} disabled={tile(i).state === 'done'} onPick={() => { jumpToBook(categoryId, i); closeOverlay(); }} />
        ))}
      </div>
    </Sheet>
  );
}
