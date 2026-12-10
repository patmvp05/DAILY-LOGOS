import { useSyncExternalStore } from 'react';

// Results of the on-phone chapter checks (chapterCheck.ts), so the dashboard can
// say "next 49 chapters checked" and name any that failed. Per device.

export interface TextCheckEntry {
  ok: boolean;
  at: number;
  problems?: string[];
}

const STORAGE_KEY = 'dl_text_checks_v1';
const MAX_ENTRIES = 600;

type Entries = Partial<Record<string, TextCheckEntry>>;

function load(): Entries {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Entries;
  } catch {
    return {};
  }
}

let entries = load();
let version = 0;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

/** A launch checks ~50 chapters in a burst: write storage once afterwards, newest 600 only. */
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const newest = Object.entries(entries).sort((a, b) => (b[1]?.at ?? 0) - (a[1]?.at ?? 0)).slice(0, MAX_ENTRIES);
    entries = Object.fromEntries(newest);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); } catch { /* full: memory still serves */ }
  }, 1000);
}

export const textCheckKey = (versionId: string, bookName: string, chapter: number) => `${versionId}|${bookName}|${chapter}`;

export function recordTextCheck(key: string, ok: boolean, problems: string[] = []): void {
  entries = { ...entries, [key]: ok ? { ok, at: Date.now() } : { ok, at: Date.now(), problems } };
  version++;
  saveSoon();
  listeners.forEach((l) => { l(); });
}

export const getTextCheck = (key: string): TextCheckEntry | undefined => entries[key];

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

/** Re-renders on every new check result. */
export const useTextCheckVersion = () => useSyncExternalStore(subscribe, () => version);

/** When one chapter was last checked (0 if never): changes when it is loaded afresh. */
export const useTextCheckedAt = (key: string) => useSyncExternalStore(subscribe, () => entries[key]?.at ?? 0);
