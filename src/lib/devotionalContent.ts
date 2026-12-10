import { isValid, parse } from 'date-fns';
import { idbGet, idbSet } from './idb';
import { getAdjacentMonthDays, getLocalMonthDay, getRecentMonthDays, INTERNAL_DEVOTIONAL_SLUGS } from './devotionalCatalog';

// In-app devotionals: same-origin static files public/devotionals/{slug}/{MM-DD}.json,
// kept in memory and IndexedDB so a day once read works offline.

export interface DevotionalEntry {
  period?: 'morning' | 'evening';
  scripture?: string;
  reference?: string;
  body: string[];
}

export interface DevotionalContent {
  slug: string;
  date: string;
  title: string;
  entries: DevotionalEntry[];
  author: string;
  source: string;
  _cachedAt?: number;
}

const CACHE_PREFIX = 'devotional_v1_';
const STATIC_CACHE_BUST = 'b=1';
const TIMEOUT_MS = 12000;
const memory = new Map<string, DevotionalContent>();

// Insight for Living keeps only ~93 recent days and its files are named by
// month-day, so a saved copy goes stale (next year's post replaces it).
const ROLLING_SLUGS = new Set(['insight-for-living']);
const ROLLING_MAX_AGE_MS = 20 * 60 * 60 * 1000;

export function isCacheFresh(slug: string, entry: Pick<DevotionalContent, '_cachedAt'>, now = Date.now()): boolean {
  return !ROLLING_SLUGS.has(slug) || (entry._cachedAt !== undefined && now - entry._cachedAt < ROLLING_MAX_AGE_MS);
}

async function readSaved(key: string): Promise<DevotionalContent | undefined> {
  const saved = memory.get(key) ?? (await idbGet<DevotionalContent>(CACHE_PREFIX + key));
  if (saved) memory.set(key, saved);
  return saved;
}

async function download(slug: string, day: string, key: string): Promise<DevotionalContent | null> {
  const res = await fetch(`/devotionals/${slug}/${day}.json?${STATIC_CACHE_BUST}`, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    .catch(() => null);
  if (!res?.ok) return null;
  const content = { ...(await res.json() as DevotionalContent), _cachedAt: Date.now() };
  memory.set(key, content);
  await idbSet(CACHE_PREFIX + key, content);
  return content;
}

/**
 * The day's devotional, or the most recent one in the past week (a day not
 * yet published, Feb 29). A saved fresh copy needs no request; a stale one is
 * still shown offline.
 */
export async function getDevotional(slug: string, monthDay?: string): Promise<DevotionalContent> {
  const base = monthDay ? parse(monthDay, 'MM-dd', new Date(2024, 0, 1)) : new Date();
  const days = isValid(base) ? getRecentMonthDays(8, base) : [monthDay ?? getLocalMonthDay()];
  for (const day of days) {
    const key = `${slug}_${day}`;
    const saved = await readSaved(key);
    if (saved && isCacheFresh(slug, saved)) return saved;
    const result = (await download(slug, day, key)) ?? saved;
    if (result) return result;
  }
  throw new Error(`Devotional ${slug} for ${days[0]} could not be loaded.`);
}

/** Yesterday, today and tomorrow for every in-app devotional. */
export async function prefetchDevotionals(): Promise<void> {
  for (const slug of INTERNAL_DEVOTIONAL_SLUGS) {
    for (const day of getAdjacentMonthDays()) await getDevotional(slug, day).catch(() => undefined);
  }
}
