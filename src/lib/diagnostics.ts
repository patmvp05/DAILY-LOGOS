import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';
import { getSyncStatus } from './syncStatus';

// On-device event log (auth, sync, service worker), kept in localStorage and
// mirrored to Firestore's write-only `clientLogs` so a problem on one phone can
// be diagnosed remotely. Settings shows it as a copyable report.

const STORAGE_KEY = 'logos_diagnostics_v1';
const MAX_ENTRIES = 60;
const MAX_REMOTE_PER_SESSION = 20;
let remoteCount = 0;

export type DiagnosticLevel = 'info' | 'warn' | 'error';

interface Entry {
  ts: string;
  level: DiagnosticLevel;
  category: string;
  message: string;
  detail?: string;
}

export const getDeviceInfo = () => ({
  ua: navigator.userAgent,
  standalone: window.matchMedia('(display-mode: standalone)').matches,
  online: navigator.onLine,
  viewport: `${window.innerWidth}x${window.innerHeight}`,
});

function readLog(): Entry[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Entry[];
  } catch {
    return [];
  }
}

function describe(detail: unknown): string | undefined {
  if (detail === undefined) return undefined;
  const value = detail instanceof Error ? { name: detail.name, message: detail.message, code: (detail as { code?: string }).code } : detail;
  return JSON.stringify(value).slice(0, 1000);
}

export function logDiagnostic(category: string, level: DiagnosticLevel, message: string, detail?: unknown): void {
  const entry: Entry = { ts: new Date().toISOString(), level, category, message: message.slice(0, 500), detail: describe(detail) };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...readLog(), entry].slice(-MAX_ENTRIES)));
  } catch {
    // Private browsing: the remote copy is all there is.
  }
  if (remoteCount++ >= MAX_REMOTE_PER_SESSION) return;
  addDoc(collection(db, 'clientLogs'), {
    ...entry, ts: serverTimestamp(), clientTs: entry.ts, uid: auth.currentUser?.uid ?? null,
    appVersion: __APP_VERSION__, device: getDeviceInfo(),
  }).catch(() => undefined);
}

/** Human-readable report to copy and share. */
export function getDiagnosticReport(): string {
  const status = getSyncStatus();
  return [
    'The Daily Logos — Diagnostic Report',
    `Generated: ${new Date().toISOString()}`,
    `App version: ${__APP_VERSION__}`,
    `Signed in: ${auth.currentUser ? 'yes' : 'no'}`,
    `Sync: ${status.kind === 'error' ? status.message : status.kind}`,
    `Device: ${JSON.stringify(getDeviceInfo())}`,
    '',
    '--- Recent events (oldest first) ---',
    ...readLog().map((e) => `[${e.ts}] ${e.level.toUpperCase()} ${e.category}: ${e.message}${e.detail ? ` | ${e.detail}` : ''}`),
  ].join('\n');
}
