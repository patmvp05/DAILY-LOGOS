import { useSyncExternalStore } from 'react';

// The navbar's sync badge. Free of Firebase imports so it can be tested alone.

export type SyncStatus =
  | { kind: 'idle' }
  | { kind: 'offline' }
  | { kind: 'syncing' }
  | { kind: 'synced'; at: Date }
  | { kind: 'error'; message: string };

/** Failures that will not fix themselves: they stay red until a write succeeds. */
const TERMINAL = new Set(['permission-denied', 'unauthenticated', 'invalid-argument', 'not-found', 'failed-precondition']);
const HINTS: Record<string, string> = {
  'permission-denied': ' — the security rules rejected this write.',
  unavailable: ' — could not reach Firestore. This usually clears when the connection returns.',
  unauthenticated: ' — signed out. Sign in again to resume syncing.',
};

let pending = 0;
let slow = false;
let syncedAt: Date | null = null;
let error: { code: string; message: string } | null = null;
let status: SyncStatus = { kind: 'idle' };
const listeners = new Set<() => void>();

function derive(): SyncStatus {
  if (!navigator.onLine) return { kind: 'offline' };
  if (error) return { kind: 'error', message: error.message };
  if (pending > 0 && slow) return { kind: 'syncing' };
  return syncedAt ? { kind: 'synced', at: syncedAt } : { kind: 'idle' };
}

function emit() {
  status = derive();
  listeners.forEach((l) => { l(); });
}

function fail(operation: string, e: unknown) {
  const code = (e as { code?: string } | null)?.code ?? 'unknown';
  error = { code, message: `${operation} failed (${code})${HINTS[code] ?? ''}` };
  console.error(`[Sync] ${operation} failed:`, e);
}

/** Wrap a write: "Syncing…" appears only if it takes over a second. */
export async function track(operation: string, write: Promise<unknown>): Promise<void> {
  pending++;
  const timer = setTimeout(() => { slow = true; emit(); }, 1000);
  try {
    await write;
    error = null;
    syncedAt = new Date();
  } catch (e) {
    fail(operation, e);
  } finally {
    clearTimeout(timer);
    pending--;
    slow &&= pending > 0;
    emit();
  }
}

/** A snapshot arrived: the connection works, so a transient error is over. */
export function noteSnapshot(): void {
  if (error && !TERMINAL.has(error.code)) error = null;
  syncedAt ??= new Date();
  emit();
}

export function noteListenerError(operation: string, e: unknown): void {
  fail(operation, e);
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', emit);
  window.addEventListener('offline', emit);
}

export const getSyncStatus = (): SyncStatus => status;
export const useSyncStatus = (): SyncStatus => useSyncExternalStore(subscribe, getSyncStatus);

/** Test seam. */
export function _resetSyncStatus(): void {
  pending = 0;
  slow = false;
  syncedAt = null;
  error = null;
  status = { kind: 'idle' };
}
