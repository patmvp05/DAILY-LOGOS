/**
 * The ghost-click guard on every overlay, and the Bible reader's chrome.
 *
 * 1. "It opens then closes right away." iOS fires a delayed ghost click where the
 *    opening tap landed. On a full-bleed window (`fixed inset-0` on a phone) that
 *    lands INSIDE the window, on whatever control sits there: the header X, the
 *    reader's Next button. Even an inset-4 window covers all but a 16px frame. So
 *    every backdrop and every close / progress-moving handler goes through
 *    useTapGuard, and this test finds new overlays by itself.
 * 2. The reader's bottom bar was permanent, spending ~100px of a phone screen on a
 *    Close button that duplicated the header X. It appears only once the chapter
 *    has been read, over a reserved blank tail (src/lib/readerLayout.ts).
 *
 * Run with: npx tsx scripts/test-tap-guard.mts
 */
import { readFileSync, readdirSync } from 'node:fs';
import { tailClearsActionBar, actionBarPx, reservedTailPx, READER_END_SLOP_PX } from '../src/lib/readerLayout';

let pass = 0;
let fail = 0;
const failures: string[] = [];
function ok(name: string, cond: boolean, detail = '') {
  if (cond) pass++;
  else { fail++; failures.push(`✗ ${name}${detail ? ': ' + detail : ''}`); }
}

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const count = (src: string, re: RegExp) => (src.match(re) ?? []).length;

/**
 * Every dismissable overlay: the modals, the shared frames they are built on
 * (the reader's window is in ReaderModal.tsx), the verse-copy sheet and the
 * confirm dialog (which stands in front of Reset Progress).
 */
const SHARED_FRAMES = ['<ReaderWindow', '<SidePanel', '<Sheet'];
const OVERLAYS: string[] = [
  ...readdirSync(new URL('../src/components/modals/', import.meta.url)).filter((f) => f.endsWith('.tsx')).sort()
    .map((f) => `../src/components/modals/${f}`),
  ...readdirSync(new URL('../src/components/', import.meta.url)).filter((f) => ['SidePanel.tsx', 'VerseCopyPopup.tsx', 'ConfirmDialog.tsx'].includes(f))
    .map((f) => `../src/components/${f}`),
];
const usesFrame = (src: string) => SHARED_FRAMES.some((t) => src.includes(t));

/** Full-bleed: its WINDOW is `fixed inset-0` (a backdrop carries a `bg-black/…` scrim), or it uses the reader's window. */
function isFullBleed(src: string): boolean {
  return src.includes('<ReaderWindow') || [...src.matchAll(/className="(fixed inset-0[^"]*)"/g)]
    .some((m) => !m[1].includes('bg-black/'));
}

/** Handler names that close or move progress. A wrongly named one is caught by ACTIONS below. */
const RISKY = /close|clear|primary|finish|undo|next|done|^on(Confirm|Cancel)$/i;
const ACTIONS = 'closeOverlay|closeConfirm|readNext|stepBack|undoFinish|jumpToBook|logProverb|logDevotional|resetPlan';

/** Names bound to useTapGuard, plus props handed one (`onConfirm={guardedConfirm}`). */
function guardedNames(src: string): Set<string> {
  const names = new Set([...src.matchAll(/const (\w+) = useTapGuard\(/g)].map((m) => m[1]));
  for (const m of src.matchAll(/ (\w+)=\{(\w+)\}/g)) if (names.has(m[2])) names.add(m[1]);
  return names;
}

// ── The hook
{
  const hook = read('../src/hooks/useOverlayDismiss.ts');
  ok('useTapGuard exists', hook.includes('export function useTapGuard'));
  ok('useOverlayDismiss is gone (backdrops use useTapGuard too)', !hook.includes('useOverlayDismiss'));
  const grace = /const GRACE_MS = (\d+)/.exec(hook);
  ok('the grace is longer than the ghost-click latency', Number(grace?.[1] ?? 0) >= 350, `found ${grace?.[1]}`);
  ok('the guard blocks by time, not by swallowing every click', /Date\.now\(\) (>=|<) readyAt/.test(hook));
}

// ── Every overlay guards its backdrop and its close / progress handlers
{
  let fullBleed = 0;
  for (const rel of OVERLAYS) {
    const file = rel.split('/').pop() ?? rel;
    const src = read(rel);
    if (isFullBleed(src)) fullBleed++;
    ok(`${file} no longer uses useOverlayDismiss`, !src.includes('useOverlayDismiss('));
    ok(`${file} applies useTapGuard`, src.includes('useTapGuard(') || usesFrame(src),
       'the ghost click lands INSIDE the window, where the close controls are');

    const guarded = guardedNames(src);
    const bare = [...src.matchAll(/onClick=\{(\w+)\}/g)].map((m) => m[1]).filter((n) => RISKY.test(n) && !guarded.has(n));
    ok(`${file} has no unguarded close/progress handler`, bare.length === 0,
       `unguarded: ${[...new Set(bare)].join(', ')} — wrap with useTapGuard`);
    const inline = new RegExp(`onClick=\\{\\(\\) => \\{?\\s*(${ACTIONS})\\(`).exec(src);
    ok(`${file} calls no close/progress action straight from onClick`, !inline && !new RegExp(`onClick=\\{(${ACTIONS})\\}`).test(src),
       inline?.[1] ?? 'onClick={action}');
  }
  ok('the reader is full-bleed', isFullBleed(read('../src/components/modals/ReaderModal.tsx')));
  ok('the sprint sheet is full-bleed', isFullBleed(read('../src/components/modals/ScriptureSprintModal.tsx')));
  ok('the classifier matches some but not all', fullBleed > 0 && fullBleed < OVERLAYS.length, String(fullBleed));

  // It may stay mounted and toggle, so a mount-time grace would expire once at boot.
  const cd = read('../src/components/ConfirmDialog.tsx');
  ok('ConfirmDialog re-arms its grace on every open',
     /useTapGuard\([^;]*,\s*[\w.?]+\)\s*;/.test(cd) || /function \w+\(\{[^}]*\bconfirm\b[^}]*\}[^)]*\)[^{]*\{[^]*?useTapGuard\(/.test(cd),
     'pass a reset key, or call useTapGuard in a component mounted per open');
  ok('ConfirmDialog guards its confirm action too', count(cd, /useTapGuard\(/g) >= 2,
     'this dialog is what stands in front of Reset Progress');
}

// ── The reading window shared by the reader, the daily proverb and the devotional reader
{
  const reader = read('../src/components/modals/ReaderModal.tsx');
  ok('the window guards its backdrop and header button', /const guardedClose = useTapGuard\(onClose\)/.test(reader)
     && count(reader, /onClick=\{guardedClose\}/g) === 2);
  ok('the header pads for the status bar / Dynamic Island', reader.includes("paddingTop: 'calc(env(safe-area-inset-top"));
  ok('the text sits in the centered reading column', reader.includes('max-w-[680px] mx-auto'));
  ok('the scroller contains its overscroll', /overflow-y-auto ios-scroll/.test(reader));
  ok('the default tail clears the home indicator', /tail = 'calc\([^']*env\(safe-area-inset-bottom/.test(reader));
  for (const file of ['ProverbModal.tsx', 'DevotionalReaderModal.tsx']) {
    const src = read(`../src/components/modals/${file}`);
    ok(`${file} uses the reader's window and column`, src.includes('<ReaderWindow') && src.includes('<Scroller'));
  }
}

// ── The reader's chrome
{
  const src = read('../src/components/modals/ReaderModal.tsx');
  const barIdx = src.indexOf('key="reader-action-bar"');
  const condIdx = src.indexOf('{ready && atEnd && (');
  ok('the action bar renders only once the chapter is read', barIdx > 0 && condIdx > 0 && condIdx < barIdx,
     'a permanent bar costs ~100px of every phone screen');
  ok('there is exactly one close affordance, the header X', count(src, /'Close reader'/g) === 1);
  ok('the bottom bar carries no Close button', !/reader-action-bar[\s\S]*?Close\s*<\/button>/.test(src));
  // A short chapter shows the bar inside the ghost-click window.
  ok('Next chapter is guarded and goes through readNext',
     /const next = useTapGuard\(\(\) => \{ readNext\(categoryId\); \}\)/.test(src) && /reader-action-bar[\s\S]*?onClick=\{next\}/.test(src));
  ok('the reader reads at the plan position, not the raw pointer', src.includes('readingPosition(prog, completedBooks)'));
  ok('a chapter change remounts the pane (scroll, selection and bar reset)', /<ChapterPane key=\{/.test(src));
  ok('the bar keeps the home-indicator inset', /reader-action-bar[\s\S]*?env\(safe-area-inset-bottom/.test(src));
  ok('the tail below the last verse is the shared constant', src.includes('tail={READER_TAIL_CSS}'));
  ok('the text is not scrolled out of the bar\'s way', !/scrollTo\(\{ top: el\.scrollHeight/.test(src));
  ok('both reveal paths use the shared end test', count(src, /atScrollEnd\(/g) >= 2 && !/clientHeight \+ \d|scrollHeight - \d/.test(src));
  ok('the end test uses the slop the tail was sized for',
     /atScrollEnd = [^;]*READER_END_SLOP_PX/.test(read('../src/lib/readerLayout.ts')));
  // The spinner always fits: measuring it flashed the bar over the next, unread chapter.
  ok('atEnd is only measured on a loaded chapter', src.includes('if (!ready) return;') && src.includes('if (ready && atScrollEnd(el))'));
  ok('the action bar has no exit animation', !/reader-action-bar[\s\S]{0,400}exit=\{/.test(src));
  ok('"Download again" skips every saved copy', src.includes('refetchChapterText') && src.includes('setAttempt({ fresh: true })')
     && src.includes('<TextCheckBadge check={data._check} onRetry={onRefetch} />'));
}

// ── The daily proverb and the devotional reader
{
  const proverb = read('../src/components/modals/ProverbModal.tsx');
  ok('"Done reading" logs the proverb and closes, guarded',
     /const finish = useTapGuard\(\(\) => \{ logProverb\(chapter\); closeOverlay\(\); \}\)/.test(proverb)
     && count(proverb, /onClick=\{finish\}/g) === 1);
  ok('the header ✓ only closes', proverb.includes('onClose={closeOverlay}'));
  ok('the proverb has no journal', !/journal/i.test(proverb));

  const dev = read('../src/components/modals/DevotionalReaderModal.tsx');
  ok('closing logs a read only once it loaded', /if \(load\.kind === 'ready'\) logDevotional\(name\)/.test(dev));
  ok('the end-of-reading Done is guarded', dev.includes('const done = useTapGuard(onDone)') && dev.includes('onClick={done}'));
  ok('the devotional has no permanent Done bar under the scroller', !/<\/Scroller>\s*<div/.test(dev));
}

// ── The reserved-tail invariant, across plausible devices
{
  for (const sab of [0, 20, 34, 44, 50]) {
    for (const wide of [false, true]) {
      ok(`tail clears the action bar (safe-area ${sab}px, ${wide ? 'wide' : 'narrow'})`, tailClearsActionBar(sab, wide),
         `tail ${reservedTailPx(sab)}px vs bar ${actionBarPx(sab, wide)}px + ${READER_END_SLOP_PX}px slop`);
    }
  }
  ok('the bar grows with the safe-area inset', actionBarPx(34, false) > actionBarPx(0, false));
  ok('so does the tail', reservedTailPx(34) > reservedTailPx(0));
}

// ── The verse-copy sheet opens from a verse number inside the reader
{
  const vcp = read('../src/components/VerseCopyPopup.tsx');
  ok('its backdrop and close button are guarded', vcp.includes('const close = useTapGuard(onClose)') && count(vcp, /onClick=\{close\}/g) === 2);
  ok('its Copy button is deliberately NOT guarded', vcp.includes('onClick={() => void copy()}'),
     'blocking harmless actions just makes the first tap feel dead');
}

console.log('');
if (fail === 0) {
  console.log(`TAP-GUARD PASS ${pass} / ${pass}`);
} else {
  console.log(`TAP-GUARD FAIL ${fail} / ${pass + fail}`);
  failures.forEach((f) => console.log('  ' + f));
  process.exit(1);
}
