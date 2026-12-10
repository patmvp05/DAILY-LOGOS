import { delMany, keys } from 'idb-keyval';
import { idbDel, idbGet, idbSet } from './idb';
import { BIBLE_VERSION_NAMES, BOLLS_BIBLE_BOOK_IDS, DEFAULT_BIBLE_VERSION, getBibleVersion, resolveBibleVersion } from '../constants';
import { checkChapterVerses, type ChapterCheck } from './chapterCheck';
import { recordTextCheck, textCheckKey } from './textCheckLog';

// The single source of every scripture text in the app (reader, proverb, card
// previews). WEB and KJV come from bible-api.com; the seven stored translations
// from same-origin static files under public/bible/ (see AGENTS.md).

export interface ChapterVerse {
  verse: number;
  text: string;
  /** A passage printed as one (NCV Numbers 7:12-83) covers verse..verseEnd: see verseLabel.ts. */
  verseEnd?: number;
}

export interface ChapterTextResponse {
  reference: string;
  verses: ChapterVerse[];
  translationId: string;
  translationName: string;
  /** The KJV stand-in for a translation that failed to load. Never saved to disk. */
  _fallback?: boolean;
  /** The completeness check of this copy; computed on every load, never saved. */
  _check?: ChapterCheck;
}

// Bump CACHE_PREFIX (older copies are deleted) and STATIC_CACHE_BUST whenever
// the committed text changes in a way a saved copy must not survive: a saved
// chapter is otherwise kept forever. v8/b=4: NIV psalm titles (Oct 2026).
const CACHE_PREFIX = 'chapter_text_v8_';
const STATIC_CACHE_BUST = 'b=4';
const TIMEOUT_MS = 12000;
const WORDS_PER_MINUTE = 225;

const memory = new Map<string, ChapterTextResponse>();

const cacheKey = (id: string, bookName: string, chapter: number) => `${CACHE_PREFIX}${id}_${bookName}_${chapter}`;

/** Strip the stray markup bible-api.com sometimes returns. */
export function cleanVerseText(raw: string): string {
  return raw
    .replace(/<S>[^<]*<\/S>/gi, '')
    .replace(/<sup>[^<]*<\/sup>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  return res.ok ? ((await res.json()) as T) : null;
}

interface BibleApiResponse {
  verses?: { verse: number; text: string }[];
  translation_id?: string;
  translation_name?: string;
}

async function fromBibleApi(bookName: string, chapter: number, code: string): Promise<ChapterTextResponse | null> {
  // single_chapter_book_matching=indifferent: otherwise "Jude 1" means verse 1 of Jude.
  const data = await fetchJson<BibleApiResponse>(
    `https://bible-api.com/${encodeURIComponent(bookName)}+${chapter}?translation=${code}&single_chapter_book_matching=indifferent`);
  const verses = (data?.verses ?? []).map((v) => ({ verse: v.verse, text: cleanVerseText(v.text) })).filter((v) => v.text);
  if (!verses.length) return null;
  return {
    reference: `${bookName} ${chapter}`,
    verses: verses.sort((a, b) => a.verse - b.verse),
    translationId: data?.translation_id ?? code,
    translationName: data?.translation_name ?? code,
  };
}

async function fromStatic(bookName: string, chapter: number, code: string, name: string): Promise<ChapterTextResponse | null> {
  const data = await fetchJson<ChapterTextResponse>(`/bible/${code}/${BOLLS_BIBLE_BOOK_IDS[bookName]}/${chapter}.json?${STATIC_CACHE_BUST}`);
  return data?.verses.length ? { ...data, translationName: name } : null;
}

async function download(id: string, bookName: string, chapter: number): Promise<ChapterTextResponse> {
  const v = getBibleVersion(id);
  const primary = v.source === 'bolls' ? fromStatic(bookName, chapter, v.code, v.name) : fromBibleApi(bookName, chapter, v.code);
  const result = await primary.catch(() => null);
  if (result) return result;
  // The KJV stand-in, labeled as what it is, with its own full timeout.
  const kjv = id === 'kjv' ? null : await fromBibleApi(bookName, chapter, 'kjv').catch(() => null);
  if (!kjv) throw new Error(`${bookName} ${chapter} could not be loaded.`);
  return { ...kjv, _fallback: true };
}

/** Check a copy and record the result. A KJV stand-in fails: it is not the requested text. */
function withCheck(result: ChapterTextResponse, id: string, bookName: string, chapter: number): ChapterTextResponse {
  const check = checkChapterVerses(result.verses, bookName, chapter, id);
  const shown = result._fallback
    ? { ...check, ok: false, problems: [`Showing the King James Version: the ${BIBLE_VERSION_NAMES[id] ?? id} copy could not be loaded`, ...check.problems] }
    : check;
  recordTextCheck(textCheckKey(id, bookName, chapter), shown.ok, shown.problems);
  return { ...result, _check: shown };
}

/**
 * A chapter in the selected translation: memory, then IndexedDB, then the
 * network. Every copy is checked; only a passing copy of the requested
 * translation is saved, and a saved copy that fails is downloaded again.
 */
export async function getChapterText(bookName: string, chapter: number, version: string = DEFAULT_BIBLE_VERSION): Promise<ChapterTextResponse> {
  const id = resolveBibleVersion(version);
  const key = cacheKey(id, bookName, chapter);
  const inMemory = memory.get(key);
  if (inMemory) return inMemory;
  const saved = await idbGet<ChapterTextResponse>(key);
  const fromDisk = saved && withCheck(saved, id, bookName, chapter);
  if (fromDisk?._check?.ok) {
    memory.set(key, fromDisk);
    return fromDisk;
  }
  const checked = withCheck(await download(id, bookName, chapter), id, bookName, chapter);
  memory.set(key, checked);
  if (!checked._fallback && checked._check?.ok) await idbSet(key, { ...checked, _check: undefined });
  return checked;
}

/** "Download again": skip every saved copy. */
export async function refetchChapterText(bookName: string, chapter: number, version: string = DEFAULT_BIBLE_VERSION): Promise<ChapterTextResponse> {
  const key = cacheKey(resolveBibleVersion(version), bookName, chapter);
  memory.delete(key);
  await idbDel(key);
  return getChapterText(bookName, chapter, version);
}

export function readMinutes(verses: ChapterVerse[]): number {
  const words = verses.reduce((n, v) => n + v.text.split(/\s+/).filter(Boolean).length, 0);
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/** Reading time of a chapter already loaded this session (no network), or null. */
export function loadedReadMinutes(bookName: string, chapter: number, version: string): number | null {
  const ct = memory.get(cacheKey(resolveBibleVersion(version), bookName, chapter));
  return ct?._check?.ok ? readMinutes(ct.verses) : null;
}

/** Free storage held by older text versions and the retired preview cache. Runs once per version. */
export async function purgeOldCaches(): Promise<void> {
  const marker = `purged_before_${CACHE_PREFIX}`;
  if (localStorage.getItem(marker)) return;
  Object.keys(localStorage).filter((k) => k.startsWith('bible_chapter_cache_')).forEach((k) => { localStorage.removeItem(k); });
  const old = (await keys()).filter((k) => typeof k === 'string' && k.startsWith('chapter_text_') && !k.startsWith(CACHE_PREFIX));
  await delMany(old);
  localStorage.setItem(marker, '1');
}
