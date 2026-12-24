import { Check } from 'lucide-react';

/** `hot`: the current or recommended book. */
export type TileState = 'done' | 'hot' | 'open';

const SURFACE: Record<TileState, string> = { done: 'sf-done', hot: 'sf-hot', open: '' };

interface Props {
  name: string;
  note: string;
  state: TileState;
  disabled?: boolean;
  onPick: () => void;
}

/** A book in the book picker, the Book Finished sheet and the Full Plan. */
export function BookTile({ name, note, state, disabled, onPick }: Props) {
  return (
    <button type="button" disabled={disabled} onClick={onPick}
      className={`sf ${SURFACE[state]} rounded-[var(--r-tile)] min-h-[84px] p-4 flex flex-col justify-between gap-2 text-left active:scale-[0.98] transition-transform disabled:cursor-default`}>
      <span className="w-full flex items-start justify-between gap-2 text-[17px] font-bold leading-tight">
        {name}
        {state === 'done' && <Check size={18} strokeWidth={3.4} className="shrink-0 text-accent" />}
      </span>
      <span className="text-[14px] font-semibold sf-mut tabular-nums">{note}</span>
    </button>
  );
}
