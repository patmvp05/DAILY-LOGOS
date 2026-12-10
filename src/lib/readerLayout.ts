import { useEffect, useState } from 'react';

// The reader's action bar is a flex sibling of the scroller, so revealing it
// shortens the scroller. Nothing moves, but the bottom strip becomes bar instead
// of text, so the blank tail below the last verse is kept >= bar + slop: the bar
// only ever appears over blank space. (Scrolling the text out of its way instead
// is a visible ~100px jump and fights iOS momentum scrolling.)

/** Slop in the "scrolled to the end" test, absorbing fractional scrollHeight. */
export const READER_END_SLOP_PX = 24;

/** Bottom padding of the reader's text column. Grows with the home indicator. */
export const READER_TAIL_CSS = 'calc(7.5rem + env(safe-area-inset-bottom, 0px))';
export const reservedTailPx = (safeArea: number) => 120 + safeArea;

/** 1px border + py-4 (sm:py-5) + a 52px button + max(1rem, safe area). */
export const actionBarPx = (safeArea: number, wide: boolean) => 1 + (wide ? 20 : 16) + 52 + Math.max(16, safeArea);

/** The invariant: holds for both reveal paths, scrolled to the end and fits without scrolling. */
export const tailClearsActionBar = (safeArea: number, wide: boolean) =>
  reservedTailPx(safeArea) >= actionBarPx(safeArea, wide) + READER_END_SLOP_PX;

/** Scrolled to the end, or the content fits without scrolling (scrollTop is then 0). */
export const atScrollEnd = (el: HTMLElement) =>
  el.scrollTop + el.clientHeight >= el.scrollHeight - READER_END_SLOP_PX;

export type Load<T> = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; data: T };

/** Runs `get` whenever `key` changes; a result is only shown for the request it answers. */
export function useLoad<T>(get: () => Promise<T>, key: object): Load<T> {
  const [done, setDone] = useState<{ key: object; load: Load<T> } | null>(null);
  useEffect(() => {
    let live = true;
    get().then(
      (data) => { if (live) setDone({ key, load: { kind: 'ready', data } }); },
      () => { if (live) setDone({ key, load: { kind: 'error' } }); },
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the request's identity
  }, [key]);
  return done?.key === key ? done.load : { kind: 'loading' };
}
