import {
  collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, writeBatch,
  type Query, type QuerySnapshot,
} from 'firebase/firestore';
import type { CloudSnapshot, PlanChange } from '../state/reducer';
import type { AppState, Devotional, HistoryEntry, Progress, ProverbJournal, ScriptureSprint, SprintHour, Settings } from '../types';
import { db } from './firebase';
import { orderDevotionals, devotionalsToUpload, toDevotionalDoc } from './devotionalSync';
import { progressToSave, toProgress } from './plan';
import { toTheme } from './storage';
import { noteListenerError, noteSnapshot, track } from './syncStatus';

// Every Firestore read and write. Layout: users/{uid} (settings) and its
// subcollections; the security rules in firestore.rules check each shape.

type CollectionName = 'progress' | 'history' | 'journals' | 'devotionals' | 'completedBooks' | 'sprints';
const col = (uid: string, name: CollectionName) => collection(db, 'users', uid, name);
const userDoc = (uid: string) => doc(db, 'users', uid);
const bookDoc = (uid: string, key: string) => doc(col(uid, 'completedBooks'), key.replace(/[^a-zA-Z0-9_-]/g, '_'));

function splitKey(key: string) {
  const i = key.indexOf(':');
  return { categoryId: key.slice(0, i), bookName: key.slice(i + 1) };
}

const progressDoc = (p: Progress) => ({ ...p, updatedAt: serverTimestamp() });

export function writeChange(uid: string, c: PlanChange): Promise<void> {
  const batch = writeBatch(db);
  if (c.progress) batch.set(doc(col(uid, 'progress'), c.progress.categoryId), progressDoc(c.progress));
  c.addHistory?.forEach((h) => batch.set(doc(col(uid, 'history'), h.id), h));
  c.removeHistory?.forEach((id) => batch.delete(doc(col(uid, 'history'), id)));
  c.addBooks?.forEach((k) => batch.set(bookDoc(uid, k), { ...splitKey(k), completedAt: new Date().toISOString() }));
  c.removeBooks?.forEach((k) => batch.delete(bookDoc(uid, k)));
  return track('Saving your reading', batch.commit());
}

/** startDate, theme and updatedAt always go together: the rules require all three to create the doc. */
export const writeSettings = (uid: string, s: Pick<Settings, 'startDate' | 'theme'>) =>
  track('Saving settings', setDoc(userDoc(uid), { startDate: s.startDate, theme: s.theme, updatedAt: serverTimestamp() }, { merge: true }));

export function writeDevotionals(uid: string, list: Devotional[]): Promise<void> {
  const batch = writeBatch(db);
  list.forEach((d) => batch.set(doc(col(uid, 'devotionals'), d.id), toDevotionalDoc(d)));
  return track('Saving devotionals', batch.commit());
}

export const deleteDevotional = (uid: string, id: string) =>
  track('Deleting a devotional', deleteDoc(doc(col(uid, 'devotionals'), id)));

export const deleteJournal = (uid: string, id: string) =>
  track('Deleting a journal', deleteDoc(doc(col(uid, 'journals'), id)));

/** One hour only, field-merged, so two devices ticking different hours both survive. */
export const writeSprintHour = (uid: string, date: string, hour: number, slot: SprintHour) =>
  track('Saving the sprint', setDoc(doc(col(uid, 'sprints'), date), {
    date, hours: { [hour]: { done: slot.done, reference: slot.reference ?? '' } }, updatedAt: serverTimestamp(),
  }, { merge: true }));

export const deleteSprint = (uid: string, date: string) =>
  track('Deleting the sprint', deleteDoc(doc(col(uid, 'sprints'), date)));

/** Delete the reading plan (journals and devotionals are kept) and restart it today. */
export async function resetPlan(uid: string, startDate: string, theme: Settings['theme']): Promise<void> {
  const names: CollectionName[] = ['progress', 'history', 'completedBooks'];
  const refs = (await Promise.all(names.map((n) => getDocs(col(uid, n))))).flatMap((s) => s.docs.map((d) => d.ref));
  for (let i = 0; i < refs.length; i += 450) {
    const batch = writeBatch(db);
    refs.slice(i, i + 450).forEach((r) => { batch.delete(r); });
    await track('Resetting the plan', batch.commit());
  }
  await writeSettings(uid, { startDate, theme });
}

function toIso(v: unknown): string {
  if (typeof v === 'string') return v;
  return v && typeof v === 'object' && 'toDate' in v ? (v as { toDate: () => Date }).toDate().toISOString() : '';
}

const rows = <T>(s: QuerySnapshot) => s.docs.map((d) => ({ id: d.id, ...d.data() }) as T);

function completedKeys(s: QuerySnapshot): string[] {
  return s.docs.map((d) => {
    const data = d.data() as { categoryId?: string; bookName?: string; key?: string };
    return data.categoryId && data.bookName ? `${data.categoryId}:${data.bookName}` : (data.key ?? '');
  }).filter(Boolean);
}


/** First snapshot only: put this device's devotionals into the cloud (see devotionalsToUpload). */
function seedDevotionals(uid: string, local: Devotional[], cloud: Devotional[], first: boolean): Devotional[] {
  const missing = first ? devotionalsToUpload(local, cloud) : [];
  if (missing.length) void writeDevotionals(uid, missing);
  return orderDevotionals([...cloud, ...missing]);
}

/** Listen to all of a user's data. Returns the unsubscribe function. */
export function listenToCloud(
  uid: string,
  getState: () => AppState,
  emit: (s: CloudSnapshot) => void,
  onError: () => void,
): () => void {
  let firstDevotionals = true;
  let failed = false;
  const fail = (name: string) => (e: unknown) => {
    noteListenerError(`Listening to ${name}`, e);
    if (!failed) onError();
    failed = true;
  };
  const watch = (name: string, ref: Query, handle: (s: QuerySnapshot) => void) =>
    onSnapshot(ref, (s) => { handle(s); noteSnapshot(); }, fail(name));

  const subs = [
    onSnapshot(userDoc(uid), (s) => {
      const data = s.data() ?? {};
      emit({ kind: 'settings', startDate: toIso(data.startDate), theme: toTheme(data.theme) });
      noteSnapshot();
    }, fail('settings')),
    watch('progress', col(uid, 'progress'), (s) => {
      const docs = s.docs.map((d) => toProgress(d.id, d.data() as Partial<Progress>));
      const local = getState().progress;
      emit({ kind: 'progress', docs });
      progressToSave(local, docs).forEach((progress) => { void writeChange(uid, { progress }); });
    }),
    watch('completed books', col(uid, 'completedBooks'), (s) => { emit({ kind: 'completedBooks', keys: completedKeys(s) }); }),
    watch('history', query(col(uid, 'history'), orderBy('timestampMillis', 'desc')), (s) => {
      emit({ kind: 'history', entries: rows<HistoryEntry>(s) });
    }),
    watch('journals', col(uid, 'journals'), (s) => { emit({ kind: 'journals', journals: rows<ProverbJournal>(s) }); }),
    watch('devotionals', col(uid, 'devotionals'), (s) => {
      const devotionals = seedDevotionals(uid, getState().customDevotionals, rows<Devotional>(s), firstDevotionals);
      firstDevotionals = false;
      emit({ kind: 'devotionals', devotionals });
    }),
    watch('sprints', col(uid, 'sprints'), (s) => { emit({ kind: 'sprints', sprints: rows<ScriptureSprint & { id: string }>(s) }); }),
  ];
  return () => { subs.forEach((unsub) => { unsub(); }); };
}
