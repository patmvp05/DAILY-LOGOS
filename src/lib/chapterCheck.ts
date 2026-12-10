import VERSE_COUNTS from '../../scripts/lib/verse-counts.json';

// Is this chapter's text complete? Checked on the phone every time a chapter is
// loaded (NCV Numbers 7 once showed 17 of its 89 verses and nobody could tell).
// Same verse table and rules as scripts/lib/bible-check.mjs; a test asserts the
// two agree on every stored chapter.

export interface ChapterCheck {
  ok: boolean;
  /** Last verse number of the chapter in this translation (3 John: 14 or 15). */
  lastVerse: number;
  /** Verses printed only as footnotes in this translation (e.g. Matt 17:21). */
  footnoted: number[];
  /** Verse numbers that should be here and are not. */
  missing: number[];
  /** Plain-language reasons when ok is false. */
  problems: string[];
}

interface NumberedVerse {
  verse: number;
  verseEnd?: number;
  text: string;
}

const counts = VERSE_COUNTS.chapters as Partial<Record<string, number[]>>;
const alternates = VERSE_COUNTS.alternateLastVerse as unknown as Partial<Record<string, number[] | string>>;
const omittable = VERSE_COUNTS.omittable.verses;
const JUNK_TEXT = /prohibited me from using|bolls\.life|biblegateway\.com|All rights reserved|Copyright ©/i;

// WEB prints the doxology of Romans 16:25-27 as Romans 14:24-26 (read from the
// live service). WEB only: the stored translations stay checked exactly.
const WEB_LAST_VERSE: Partial<Record<string, number>> = { 'Romans 14': 26, 'Romans 16': 25 };

function allowedLastVerses(key: string, tableLast: number, versionId?: string): number[] {
  const alt = alternates[key];
  const web = versionId === 'web' ? WEB_LAST_VERSE[key] : undefined;
  return [tableLast, ...(Array.isArray(alt) ? alt : []), ...(web === undefined ? [] : [web])];
}

/** Every verse number covered (a combined passage covers verse..verseEnd), and numbering problems. */
function coverage(verses: NumberedVerse[]): { have: Set<number>; problems: string[] } {
  const have = new Set<number>();
  const problems: string[] = [];
  let lastEnd = 0;
  for (const { verse: start, verseEnd, text } of verses) {
    const end = verseEnd ?? start;
    if (!Number.isInteger(start) || !Number.isInteger(end) || end < start) {
      problems.push(`Bad verse number ${start}`);
      continue;
    }
    if (start <= lastEnd) problems.push(`Verse ${start} is out of order or repeated`);
    if (!text.trim()) problems.push(`Verse ${start} is empty`);
    lastEnd = Math.max(lastEnd, end);
    for (let n = start; n <= end; n++) have.add(n);
  }
  return { have, problems };
}

/** A notice in place of scripture, or most verses sharing one text (a placeholder repeated). */
function textProblems(texts: string[]): string[] {
  const problems = texts.some((t) => JUNK_TEXT.test(t)) ? ['Contains a notice instead of scripture'] : [];
  const freq = new Map<string, number>();
  texts.forEach((t) => freq.set(t, (freq.get(t) ?? 0) + 1));
  const top = Math.max(0, ...freq.values());
  if (texts.length >= 5 && top > texts.length / 2) problems.push(`${top} of ${texts.length} verses have identical text`);
  return problems;
}

interface Fit { last: number; missing: number[]; extra: number[] }

/** The allowed last verse that explains the most of what is there. */
function bestFit(allowed: number[], have: Set<number>, mayOmit: Set<number>): Fit {
  const fits = allowed.map((last) => ({
    last,
    missing: Array.from({ length: last }, (_, i) => i + 1).filter((n) => !have.has(n) && !mayOmit.has(n)),
    extra: [...have].filter((n) => n > last).sort((a, b) => a - b),
  }));
  const size = (f: Fit) => f.missing.length + f.extra.length;
  return fits.reduce((best, f) => (size(f) < size(best) ? f : best));
}

export function checkChapterVerses(verses: NumberedVerse[], bookName: string, chapter: number, versionId?: string): ChapterCheck {
  const tableLast = counts[bookName]?.[chapter - 1];
  if (tableLast === undefined) {
    return { ok: false, lastVerse: 0, footnoted: [], missing: [], problems: [`No verse count for ${bookName} ${chapter}`] };
  }
  const key = `${bookName} ${chapter}`;
  const mayOmit = new Set(omittable.filter((r) => r.split(':')[0] === key).map((r) => Number(r.split(':')[1])));
  const { have, problems } = coverage(verses);
  problems.push(...textProblems(verses.map((v) => v.text)));
  const fit = bestFit(allowedLastVerses(key, tableLast, versionId), have, mayOmit);
  if (fit.missing.length) problems.push(`Missing ${describeVerses(fit.missing)}`);
  if (fit.extra.length) problems.push(`Unexpected ${describeVerses(fit.extra)}`);
  const footnoted = [...mayOmit].filter((n) => n <= fit.last && !have.has(n)).sort((a, b) => a - b);
  return { ok: problems.length === 0, lastVerse: fit.last, footnoted, missing: fit.missing, problems };
}

/** "verse 4", "verses 12–83", "verses 3, 7 and 9–11". */
export function describeVerses(nums: number[]): string {
  const sorted = [...nums].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    while (i + 1 < sorted.length && sorted[i + 1] === sorted[i] + 1) i++;
    runs.push(start === sorted[i] ? String(start) : `${start}–${sorted[i]}`);
  }
  const list = runs.length > 1 ? `${runs.slice(0, -1).join(', ')} and ${runs[runs.length - 1]}` : runs[0];
  return `${sorted.length === 1 ? 'verse' : 'verses'} ${list}`;
}
