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
