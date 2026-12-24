import { RotateCcw } from 'lucide-react';
import { CATEGORIES_BY_ID, type Book } from '../../constants';
import { bookKey, openNote } from '../../lib/plan';
import { useTapGuard } from '../../hooks/useOverlayDismiss';
import { jumpToBook, undoFinish, useAppState } from '../../state/store';
import { closeOverlay, type Overlay } from '../../state/ui';
import { BookTile } from '../BookTile';
import { Sheet } from '../SidePanel';

type Props = Extract<Overlay, { kind: 'bookFinished' }>;

function OtherBook({ book, resumeAt, onPick }: { book: Book; resumeAt: number | undefined; onPick: () => void }) {
  // The sheet opens from a + or Next tap; its ghost click must not pick a book.
  const pick = useTapGuard(onPick);
  return <BookTile name={book.name} note={openNote(book.chapters, resumeAt)} state="open" onPick={pick} />;
}

/** "You finished X. Up next: Y." Opened by readNext, in place of the reader. */
export default function BookFinishedModal({ overlay }: { overlay: Props }) {
  const { progress, completedBooks } = useAppState();
  const close = useTapGuard(closeOverlay);
  const undo = useTapGuard(() => { undoFinish(overlay); closeOverlay(); });
  const category = CATEGORIES_BY_ID.get(overlay.categoryId);
  if (!category) return null;
  const finished = category.books[overlay.bookIndex].name;
  const next = overlay.nextBookIndex === null ? null : category.books[overlay.nextBookIndex].name;
  const partials = progress.find((p) => p.categoryId === category.id)?.partialChapters ?? {};
  const others = category.books.map((book, i) => ({ book, i }))
    .filter(({ book, i }) => !book.dailyOnly && i !== overlay.nextBookIndex && !completedBooks.has(bookKey(category.id, book.name)));

  return (
    <Sheet title={`You finished ${finished}`} note={next ? `Up next in ${category.name}: ${next}` : `That’s all of ${category.name}, 100% read`}>
      <div data-testid="book-finished-modal" className="space-y-5">
        <button type="button" onClick={close} className="btn w-full text-[18px]">{next ? `Continue with ${next}` : 'Done'}</button>
        {others.length > 0 && (
          <div>
            <h3 className="display d-section mb-3">Or choose another</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {others.map(({ book, i }) => (
                <OtherBook key={book.name} book={book} resumeAt={partials[book.name]} onPick={() => { jumpToBook(category.id, i); closeOverlay(); }} />
              ))}
            </div>
          </div>
        )}
        <button type="button" onClick={undo} className="btn btn-quiet w-full"><RotateCcw size={18} /> Undo, I&apos;m not done with {finished}</button>
      </div>
    </Sheet>
  );
}
