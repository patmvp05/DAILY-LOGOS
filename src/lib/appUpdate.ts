// A new app version waits (vite.config.ts: registerType 'prompt', no
// skipWaiting) and is applied only when nothing is open or the app is in the
// background: a reload mid-chapter read as the reader closing itself.

let apply: (() => void) | null = null;
let busy = false;

function tryApply(): void {
  if (!apply || (busy && document.visibilityState !== 'hidden')) return;
  const run = apply;
  apply = null;
  run();
}

/** From the service worker's onNeedRefresh, which can fire before React mounts. */
export function setPendingUpdate(run: () => void): void {
  apply = run;
  tryApply();
}

/** True while an overlay or confirm dialog is open. */
export function setBusy(value: boolean): void {
  busy = value;
  tryApply();
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', tryApply);

/**
 * Settings' "Force app refresh": drop the saved app files and load the newest
 * version. Progress, settings and saved chapters live elsewhere (localStorage,
 * IndexedDB) and are kept. Rejects, touching nothing, when the site can't be
 * reached: without its saved files the app would not open offline.
 */
export async function forceRefresh(): Promise<void> {
  // reset.html is never saved by the service worker, so this really asks the site.
  const site = await fetch('/reset.html', { cache: 'no-store' });
  if (!site.ok) throw new Error(`Site answered ${site.status}`);
  const workers = await navigator.serviceWorker.getRegistrations();
  await Promise.all(workers.map((w) => w.unregister()));
  await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
  window.location.reload();
}
