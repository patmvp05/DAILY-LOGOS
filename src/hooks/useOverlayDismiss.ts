import { useEffect, useRef } from 'react';

const GRACE_MS = 450;

/**
 * Ignore taps for a moment after a surface opens (or `resetKey` changes). iOS
 * fires a delayed "ghost" click where the opening tap landed; on a full-screen
 * window that lands on whatever control is now under the finger.
 */
export function useTapGuard(onTap: () => void, resetKey?: unknown): () => void {
  const readyAt = useRef(Infinity);
  useEffect(() => {
    readyAt.current = Date.now() + GRACE_MS;
  }, [resetKey]);
  return () => {
    if (Date.now() >= readyAt.current) onTap();
  };
}
