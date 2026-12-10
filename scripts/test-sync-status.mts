// The navbar's sync badge (src/lib/syncStatus.ts). Run: npx tsx scripts/test-sync-status.mts
import { _resetSyncStatus, getSyncStatus, noteListenerError, noteSnapshot, track } from '../src/lib/syncStatus';

let failed = 0;
const ok = (name: string, cond: boolean) => { if (!cond) { failed++; console.log(`✗ ${name} — ${JSON.stringify(getSyncStatus())}`); } };
const kind = () => getSyncStatus().kind;
const fail = (code: string) => Promise.reject(Object.assign(new Error('boom'), { code }));
const deferred = () => { let done = () => {}; const p = new Promise<void>((r) => { done = r; }); return { p, done }; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
console.error = () => {};
Object.defineProperty(globalThis.navigator, 'onLine', { value: true });

_resetSyncStatus();
ok('starts idle', kind() === 'idle');
await track('Saving', Promise.resolve());
ok('a finished write is synced', kind() === 'synced');

await track('Saving', fail('unavailable'));
const status = getSyncStatus();
ok('a failure shows its operation, code and hint', status.kind === 'error' && status.message.startsWith('Saving failed (unavailable) — could not reach'));
noteSnapshot();
ok('a transient error clears when a snapshot arrives', kind() === 'synced');

await track('Saving', fail('permission-denied'));
noteSnapshot();
ok('a terminal error stays red through snapshots', kind() === 'error');
await track('Saving', Promise.resolve());
ok('a later successful write clears it', kind() === 'synced');

noteListenerError('Listening to history', fail('unauthenticated').catch((e: unknown) => e));
ok('a listener failure shows red', kind() === 'error');
await track('Saving', Promise.resolve());

const quick = deferred();
const quickWrite = track('Saving', quick.p);
ok('a write under a second never shows "Syncing"', kind() === 'synced');
quick.done();
await quickWrite;
const slow = deferred();
const slowWrite = track('Saving', slow.p);
await sleep(1100);
ok('a write over a second shows "Syncing"', kind() === 'syncing');
slow.done();
await slowWrite;
ok('and settles to synced', kind() === 'synced');

if (failed) process.exit(1);
console.log('Sync status: all green.');
