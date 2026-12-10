// Combined verses: some translations print several verses as one passage (NCV
// Genesis 8:3-4, Numbers 7:12-83; NLT Numbers 1:20-21), stored once as
// { verse: 3, verseEnd: 4, text }. Everything that shows or counts verse numbers
// goes through here, so it reads "3–4" and is never split.
export interface NumberedVerse {
  verse: number;
  verseEnd?: number;
  text: string;
}

export const lastVerseOf = (v: NumberedVerse) => Math.max(v.verse, v.verseEnd ?? v.verse);

/** "3", or "3–4" for a combined passage; pass "-" for copied text ("Gen 8:3-4"). */
export function verseLabel(v: NumberedVerse, dash = '–'): string {
  const end = lastVerseOf(v);
  return end > v.verse ? `${v.verse}${dash}${end}` : String(v.verse);
}

export const lastVerseInChapter = (verses: NumberedVerse[]): number | null => {
  const last = verses.at(-1);
  return last ? lastVerseOf(last) : null;
};

/** One entry of a verse selection, which may run into later chapters. */
export interface Picked {
  chapter: number;
  v: NumberedVerse;
}

/** The tapped entry and every entry after it in its chapter. */
export const entriesFrom = (chapter: number, verses: NumberedVerse[], anchor: number): Picked[] =>
  verses.filter((v) => v.verse >= anchor).map((v) => ({ chapter, v }));

/** "John 3:16", "John 3:16-18", "John 3:35-4:2". `picked` is never empty. */
export function rangeReference(book: string, picked: Picked[]): string {
  const [first] = picked;
  const last = picked[picked.length - 1];
  const start = `${book} ${first.chapter}:${first.v.verse}`;
  const end = lastVerseOf(last.v);
  if (last.chapter !== first.chapter) return `${start}-${last.chapter}:${end}`;
  return end === first.v.verse ? start : `${start}-${end}`;
}

/** The clipboard text: reference and version, then one line per entry. */
export function copyText(book: string, picked: Picked[], versionId: string): string {
  const lines = [`${rangeReference(book, picked)} (${versionId.toUpperCase()})`];
  picked.forEach(({ chapter, v }, i) => {
    if (i > 0 && chapter !== picked[i - 1].chapter) lines.push(`[${book} ${chapter}]`);
    lines.push(`${verseLabel(v, '-')} ${v.text}`);
  });
  return lines.join('\n');
}
