/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Tests syncing the "My Devotionals" list in Settings.
 *
 * The risk is the built-in entries (Insight, My Utmost, ...): they exist on every
 * device, and the cloud copy is the master list. A first snapshot of an empty
 * cloud must not wipe them, and a built-in deleted on one device must not come
 * back from another. These tests pin that, plus the document shape the rules demand.
 *
 * Run with: npx tsx scripts/test-devotional-sync.mts
 */
import { readFileSync } from 'node:fs';
import { reducer } from '../src/state/reducer';
import { DEFAULT_DEVOTIONALS } from '../src/lib/storage';
import {
  orderDevotionals, toDevotionalDoc, devotionalsToUpload, MAX_DEVOTIONAL_URL_LENGTH,
} from '../src/lib/devotionalSync';
import type { AppState, Devotional } from '../src/types';

let pass = 0;
let fail = 0;
const failures: string[] = [];
function ok(name: string, cond: boolean, detail = '') {
  if (cond) { pass++; } else { fail++; failures.push(`✗ ${name}${detail ? ': ' + detail : ''}`); }
}
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

const dev = (id: string, name: string): Devotional => ({ id, name, description: 'd', url: 'https://x.test/' });
const ids = (l: Devotional[]) => l.map((d) => d.id).join(',');
const DEFAULT_IDS = DEFAULT_DEVOTIONALS.map((d) => d.id);

/** What src/lib/cloud.ts seedDevotionals does with a snapshot (its source is pinned below). */
const seed = (local: Devotional[], cloud: Devotional[], first: boolean) => {
  const missing = first ? devotionalsToUpload(local, cloud) : [];
  return { uploaded: missing, list: orderDevotionals([...cloud, ...missing]) };
};

const stateWith = (list: Devotional[]): AppState => ({
  progress: [], settings: { startDate: '2026-01-01', theme: 'system', bibleVersion: 'web', typography: 'default' },
  history: [], proverbJournals: [], customDevotionals: list, scriptureSprints: [], completedBooks: new Set(),
});

// ── Ordering: built-ins first in their usual order, then the user's by name
{
  const mine = [dev('zzz', 'Zebra daily'), dev('aaa', 'apple daily')];
  const shuffled = [mine[0], DEFAULT_DEVOTIONALS[4], mine[1], DEFAULT_DEVOTIONALS[0], DEFAULT_DEVOTIONALS[2]];
  const out = orderDevotionals(shuffled);
  ok('built-ins come first, in their usual order',
    ids(out.slice(0, 3)) === DEFAULT_IDS.filter((i) => ['insight', 'spurgeon', 'daily-bread'].includes(i)).join(','), ids(out));
  ok('then the user\'s own, by name (case-insensitive)', ids(out.slice(3)) === 'aaa,zzz', ids(out));
  ok('ordering is stable whatever order it starts in', ids(orderDevotionals([...shuffled].reverse())) === ids(out));
  ok('ordering does not change the input', shuffled[0].id === 'zzz');
}

// ── The document written to the cloud
{
  const d = toDevotionalDoc(dev('abc', 'N'));
  ok('the stored document has exactly name, description, url',
    Object.keys(d).sort().join(',') === 'description,name,url', Object.keys(d).join(','));
  const rules = read('../firestore.rules');
  ok('firestore.rules still demands exactly those 3 keys',
    /isValidDevotional[\s\S]*?hasAll\(\['name', 'description', 'url'\]\)[\s\S]*?keys\(\)\.size\(\) == 3/.test(rules));
  ok('the URL cap matches the rules', rules.includes('data.url.size() <= 500') && MAX_DEVOTIONAL_URL_LENGTH === 500);
}

// ── The first snapshot after launch
{
  const mine = dev('custom-1', 'My own');
  const local = [...DEFAULT_DEVOTIONALS, mine];

  let r = seed(local, [], true);
  ok('empty cloud: everything on the device is uploaded, built-ins included', ids(r.uploaded) === ids(local));
  ok('and the list is not blanked meanwhile', ids(r.list) === ids(local), ids(r.list));

  const cloudWithoutBread = DEFAULT_DEVOTIONALS.filter((d) => d.id !== 'daily-bread');
  r = seed(local, cloudWithoutBread, true);
  ok('a built-in missing from a non-empty cloud was deleted elsewhere: not brought back',
    !r.list.some((d) => d.id === 'daily-bread') && !r.uploaded.some((d) => d.id === 'daily-bread'), ids(r.list));
  ok('but an entry the user added is uploaded', r.uploaded.some((d) => d.id === 'custom-1'));
  ok('nothing is uploaded when the cloud already has everything', seed(local, local, true).uploaded.length === 0);

  r = seed(local, [], false);
  ok('later snapshots upload nothing: an emptied cloud means everything was deleted', r.uploaded.length === 0 && r.list.length === 0);
}

// ── A snapshot replaces the device's list
{
  const full = [...DEFAULT_DEVOTIONALS, dev('custom-1', 'My own')];
  const without = full.filter((d) => d.id !== 'daily-bread');
  const s = reducer(stateWith(full), { type: 'cloud', snapshot: { kind: 'devotionals', devotionals: without } });
  ok('a built-in deleted on another device disappears here', !s.customDevotionals.some((d) => d.id === 'daily-bread'));
  ok('and the rest are kept', s.customDevotionals.length === full.length - 1);
}

// ── Wiring
{
  const cloud = read('../src/lib/cloud.ts');
  ok('cloud.ts seeds as tested above',
    /const missing = first \? devotionalsToUpload\(local, cloud\) : \[\];[\s\S]{0,120}writeDevotionals\(uid, missing\)[\s\S]{0,40}orderDevotionals\(\[\.\.\.cloud, \.\.\.missing\]\)/.test(cloud));
  ok('only the first devotionals snapshot seeds',
    /seedDevotionals\([\s\S]{0,120}, firstDevotionals\);\s*firstDevotionals = false;/.test(cloud));
  ok('the stored document goes through toDevotionalDoc', cloud.includes('toDevotionalDoc(d)'));
  const reset = /export async function resetPlan[\s\S]*?\n\}/.exec(cloud)?.[0] ?? '';
  ok('Reset Progress leaves devotionals alone', reset.includes("'progress'") && !reset.includes("'devotionals'"), reset.slice(0, 200));

  const store = read('../src/state/store.ts');
  ok('adding writes to the cloud', /export function addDevotional[\s\S]{0,200}cloud\.writeDevotionals\(uid, \[d\]\)/.test(store));
  ok('removing deletes in the cloud', /export function removeDevotional[\s\S]{0,200}cloud\.deleteDevotional\(uid, id\)/.test(store));

  const settings = read('../src/components/modals/SettingsModal.tsx');
  const cap = settings.indexOf('> MAX_DEVOTIONAL_URL_LENGTH');
  ok('an over-long link is refused in Settings before any write',
    cap > 0 && cap < settings.indexOf('addDevotional({'), 'a rejected write latches the sync badge red');
}

console.log('');
if (fail === 0) {
  console.log(`DEVOTIONAL-SYNC PASS ${pass} / ${pass}`);
} else {
  console.log(`DEVOTIONAL-SYNC FAIL ${fail} / ${pass + fail}`);
  failures.forEach((f) => console.log('  ' + f));
  process.exit(1);
}
