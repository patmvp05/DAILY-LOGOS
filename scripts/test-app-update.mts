// App updates wait until nothing is open (src/lib/appUpdate.ts), and the
// service-worker config keeps them waiting. Run: npx tsx scripts/test-app-update.mts
import { readFileSync } from 'node:fs';

let state = 'visible';
const handlers: (() => void)[] = [];
(globalThis as { document?: unknown }).document = {
  get visibilityState() { return state; },
  addEventListener: (_: string, h: () => void) => { handlers.push(h); },
};
const { setBusy, setPendingUpdate } = await import('../src/lib/appUpdate');

let failed = 0;
function ok(name: string, cond: boolean, detail = '') {
  if (!cond) { failed++; console.error(`✗ ${name}${detail ? ` — ${detail}` : ''}`); }
}
const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

// ── The deferral
{
  let applied = 0;
  setBusy(true);
  setPendingUpdate(() => { applied++; });
  ok('an update waits while the reader (or a dialog) is open', applied === 0);
  state = 'hidden';
  handlers.forEach((h) => { h(); });
  ok('it applies once the app is backgrounded', applied === 1);
  state = 'visible';
  setPendingUpdate(() => { applied++; });
  ok('a second update waits too', applied === 1);
  setBusy(false);
  ok('it applies when the last overlay closes', applied === 2);
  setBusy(false);
  ok('an applied update never runs twice', applied === 2);
  setPendingUpdate(() => { applied++; });
  ok('with nothing open, it applies at once', applied === 3);
}

// ── vite.config.ts: the silent-failure guard
{
  const cfg = read('../vite.config.ts');
  const code = cfg.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

  ok("registerType is 'prompt'", /registerType:\s*'prompt'/.test(code),
     "autoUpdate hard-reloads on activation with no way to intercept");
  ok("registerType is NOT 'autoUpdate'", !/registerType:\s*'autoUpdate'/.test(code));

  // This is the one that matters most: it breaks the deferral without breaking
  // anything visible.
  ok('workbox skipWaiting is absent', !/\bskipWaiting\s*:\s*true/.test(code),
     'skipWaiting activates at install, so the worker never waits and ' +
     'onNeedRefresh never fires — the deferral silently stops working');

  ok('clientsClaim is still set', /clientsClaim:\s*true/.test(code),
     'harmless without skipWaiting, and wanted once we do activate');
}

// ── main.tsx: the handoff
{
  const main = read('../src/main.tsx');
  ok('main.tsx keeps the value registerSW returns',
     /const\s+updateSW\s*=\s*registerSW\(/.test(main),
     'that return value is the only way to activate the waiting worker');
  ok('onNeedRefresh hands the update to appUpdate.ts',
     /onNeedRefresh\(\)\s*\{[\s\S]*?setPendingUpdate\(/.test(main));
  ok('onNeedRefresh does not apply it immediately',
     !/onNeedRefresh\(\)\s*\{[\s\S]*?location\.reload/.test(main));
  ok('main.tsx never reloads the page itself', !main.includes('location.reload'));
  ok('the foreground update check is still there',
     main.includes('visibilitychange') && main.includes('registration.update()'),
     'iOS suspends PWAs for days; without this a deploy is never noticed');
}

// ── App.tsx: busy = an overlay or a confirm dialog
{
  const app = read('../src/App.tsx');
  ok('App.tsx reports the busy state', /setBusy\(busy\)/.test(app) && /overlay !== null \|\| confirm !== null/.test(app));
}

// ── Settings: the manual way to update. A cleanup dropped it once (Dec 2026).
{
  ok('Settings has the "Force app refresh" button',
     /forceRefresh\(\)/.test(read('../src/components/modals/SettingsModal.tsx')));
  const lib = read('../src/lib/appUpdate.ts');
  ok('it asks the site before deleting the saved app', lib.indexOf("fetch('/reset.html'") > 0 &&
     lib.indexOf("fetch('/reset.html'") < lib.indexOf('unregister()'),
     'offline, an app without its saved files does not open');
}

if (failed) process.exit(1);
console.log('App update deferral: all green.');
