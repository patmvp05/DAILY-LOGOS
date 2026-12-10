import { useSyncExternalStore } from 'react';

/** The one full-screen surface open at a time. */
export type Overlay =
  | { kind: 'settings' }
  | { kind: 'history' }
  | { kind: 'proverb' }
  | { kind: 'sprint' }
  | { kind: 'reader'; categoryId: string }
  | { kind: 'bookPicker'; categoryId: string }
  /** The Full Plan: one part, or every part. */
  | { kind: 'plan'; categoryId: string }
  | { kind: 'bookFinished'; categoryId: string; bookIndex: number; nextBookIndex: number | null; historyId: string }
  | { kind: 'devotional'; id: string; slug: string; name: string }
  | { kind: 'externalDevotional'; name: string; url: string };

export interface Confirm {
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'danger' | 'info';
  /** Opens a link instead of calling onConfirm. */
  href?: string;
  onConfirm?: () => void;
}

export interface Toast {
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface Ui {
  overlay: Overlay | null;
  confirm: Confirm | null;
  toast: Toast | null;
}

let ui: Ui = { overlay: null, confirm: null, toast: null };
const listeners = new Set<() => void>();

function set(patch: Partial<Ui>) {
  ui = { ...ui, ...patch };
  listeners.forEach((l) => { l(); });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export const useUi = (): Ui => useSyncExternalStore(subscribe, () => ui);

export const openOverlay = (overlay: Overlay) => { set({ overlay }); };
export const closeOverlay = () => { set({ overlay: null }); };
export const askConfirm = (confirm: Confirm) => { set({ confirm }); };
export const closeConfirm = () => { set({ confirm: null }); };
export const showToast = (message: string, tone: Toast['tone'] = 'success') => { set({ toast: { message, tone } }); };
export const clearToast = () => { set({ toast: null }); };
