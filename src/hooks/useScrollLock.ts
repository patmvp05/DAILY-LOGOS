import { useEffect } from 'react';

/** Freeze the page behind an overlay (position: fixed is the only lock iOS Safari honors). */
export function useScrollLock(lock: boolean): void {
  useEffect(() => {
    if (!lock) return;
    const y = window.scrollY;
    const style = document.body.style;
    Object.assign(style, { position: 'fixed', top: `-${y}px`, width: '100%', overflow: 'hidden' });
    return () => {
      Object.assign(style, { position: '', top: '', width: '', overflow: '' });
      requestAnimationFrame(() => { window.scrollTo(0, y); });
    };
  }, [lock]);
}
