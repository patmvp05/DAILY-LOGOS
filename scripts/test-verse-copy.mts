/**
 * Verse copy (VerseCopyPopup): the selection is a list of entries starting at
 * the tapped verse; expanding takes the next entry, loading the next chapter
 * when the loaded ones run out; contracting drops the last. A combined passage
 * (NCV Genesis 8:3-4, Numbers 7:12-83) is ONE entry, so it is never split.
 *
 * Run:  npx tsx scripts/test-verse-copy.mts
 */
import { BOOK_ABBREVIATIONS } from '../src/constants';
import {
  copyText, entriesFrom, lastVerseInChapter, rangeReference, verseLabel, type NumberedVerse, type Picked,
} from '../src/lib/verseLabel';

let pass = 0;
let fail = 0;
function assert(cond: boolean, msg: string) {
  if (cond) pass++;
  else { fail++; console.error(`  FAIL: ${msg}`); }
}

const makeVerses = (start: number, end: number): NumberedVerse[] =>
  Array.from({ length: end - start + 1 }, (_, i) => ({ verse: start + i, text: `Verse ${start + i} text.` }));

/** The popup's state, driven exactly as its buttons drive it. */
interface Sel { entries: Picked[]; count: number; chapters: number; book: Map<number, NumberedVerse[]> }

function open(book: Map<number, NumberedVerse[]>, chapter: number, anchor: number): Sel {
  return { entries: entriesFrom(chapter, book.get(chapter) ?? [], anchor), count: 1, chapters: book.size, book };
}
const loadedTo = (s: Sel) => s.entries.at(-1)?.chapter ?? 0;
const atBookEnd = (s: Sel) => s.count === s.entries.length && loadedTo(s) >= s.chapters;
const selected = (s: Sel) => s.entries.slice(0, s.count);
function expand(s: Sel): Sel {
  if (s.count < s.entries.length) return { ...s, count: s.count + 1 };
  if (atBookEnd(s)) return s; // the button is disabled
  const next = loadedTo(s) + 1;
  return { ...s, entries: [...s.entries, ...entriesFrom(next, s.book.get(next) ?? [], 0)], count: s.count + 1 };
}
const contract = (s: Sel): Sel => (s.count === 1 ? s : { ...s, count: s.count - 1 }); // disabled at 1

function bookOf(...lengths: number[]): Map<number, NumberedVerse[]> {
  return new Map(lengths.map((n, i) => [i + 1, makeVerses(1, n)]));
}
const abbr = (b: string) => BOOK_ABBREVIATIONS[b] ?? b;
// John: 21 chapters; 3 and 4 at their real lengths.
const john = bookOf(...Array.from({ length: 21 }, () => 25));
john.set(3, makeVerses(1, 36));
john.set(4, makeVerses(1, 54));

// ── Single verse
{
  const s = open(john, 3, 16);
  assert(rangeReference(abbr('John'), selected(s)) === 'Joh 3:16', `single ref: ${rangeReference(abbr('John'), selected(s))}`);
  assert(selected(s).length === 1, 'single verse count');
  assert(copyText('John', selected(s), 'ncv').startsWith('John 3:16 (NCV)'), 'single copy header');
  assert(!atBookEnd(s), 'not at book end');
}

// ── Expand and contract within a chapter
{
  let s = expand(open(john, 3, 16));
  assert(rangeReference('Joh', selected(s)) === 'Joh 3:16-17', `range ref: ${rangeReference('Joh', selected(s))}`);
  s = expand(s);
  assert(selected(s).length === 3, '3 verses');
  s = contract(contract(s));
  assert(s.count === 1, 'back at the anchor');
  assert(contract(s).count === 1, 'contract at the anchor is a no-op');
}

// ── Across a chapter boundary, and back
{
  let s = expand(open(john, 3, 35)); // 3:35-36
  s = expand(s); // into chapter 4
  assert(rangeReference('Joh', selected(s)) === 'Joh 3:35-4:1', `cross ref: ${rangeReference('Joh', selected(s))}`);
  const sel = selected(s);
  assert(sel.length === 3 && sel[0].chapter === 3 && sel[2].chapter === 4 && sel[2].v.verse === 1, 'three entries 3:35..4:1');
  const text = copyText('John', sel, 'web');
  assert(text.startsWith('John 3:35-4:1 (WEB)'), `copy header: ${text.split('\n')[0]}`);
  assert(text.includes('[John 4]'), 'chapter separator in copy text');
  s = contract(s);
  assert(rangeReference('Joh', selected(s)) === 'Joh 3:35-36', 'contract back into chapter 3');
}

// ── The end of the book, and one-chapter books
{
  let s = open(john, 21, 21);
  assert(!atBookEnd(s), 'verse 21 of 25 is not the end');
  for (let i = 0; i < 10; i++) s = expand(s);
  assert(atBookEnd(s) && rangeReference('Joh', selected(s)) === 'Joh 21:21-25', 'stops at the last verse');
  let oba = open(bookOf(21), 1, 10);
  assert(rangeReference(abbr('Obadiah'), selected(oba)) === 'Oba 1:10', 'one-chapter ref');
  for (let i = 0; i < 30; i++) oba = expand(oba);
  assert(atBookEnd(oba) && selected(oba).length === 12, 'one-chapter book stops at 21');
  assert(!atBookEnd(open(bookOf(...Array.from({ length: 50 }, () => 31)), 1, 31)), 'last verse of chapter 1 of 50 is not the end');
}

// ── Fuzz: expand to the end of Ruth and all the way back
{
  let s = open(bookOf(22, 23, 18, 22), 2, 5);
  for (let i = 0; i < 80; i++) s = expand(s);
  assert(atBookEnd(s) && rangeReference('Rut', selected(s)) === 'Rut 2:5-4:22', `fuzz end: ${rangeReference('Rut', selected(s))}`);
  assert(selected(s).length === 19 + 18 + 22, `count: ${selected(s).length}`);
  for (let i = 0; i < 100; i++) s = contract(s);
  assert(rangeReference('Rut', selected(s)) === 'Rut 2:5', 'restored to the anchor');
}

// ── Copy text, line by line
{
  let s = open(bookOf(...Array.from({ length: 40 }, (_, i) => (i === 11 ? 51 : 22))), 12, 50);
  s = expand(expand(s));
  const lines = copyText('Exodus', selected(s), 'ncv').split('\n');
  const want = ['Exodus 12:50-13:1 (NCV)', '50 Verse 50 text.', '51 Verse 51 text.', '[Exodus 13]', '1 Verse 1 text.'];
  assert(JSON.stringify(lines) === JSON.stringify(want), `copy lines: ${JSON.stringify(lines)}`);
}

// ── Abbreviations are short
for (const b of ['Genesis', 'Psalms', 'Song of Solomon', 'John', '1 Corinthians', 'Obadiah', 'Philemon', '3 John', 'Jude', 'Revelation']) {
  assert((BOOK_ABBREVIATIONS[b]?.length ?? 99) <= 3, `abbreviation for ${b}`);
}

// ── Combined verses (NCV Genesis 8:3-4, Numbers 7:12-83, 2 Chronicles 35:26-27)
{
  const gen8 = new Map([[8, [
    { verse: 1, text: 'a' }, { verse: 2, text: 'b' }, { verse: 3, verseEnd: 4, text: 'c' }, { verse: 5, text: 'd' },
  ]]]);
  const g = (s: Sel) => rangeReference('Gen', selected({ ...s, chapters: 8 }));
  assert(verseLabel({ verse: 3, verseEnd: 4, text: '' }) === '3–4', 'label 3–4');
  assert(verseLabel({ verse: 3, verseEnd: 4, text: '' }, '-') === '3-4', 'plain label 3-4');
  assert(verseLabel({ verse: 1, text: '' }) === '1', 'single verse label');
  const from2 = { ...open(gen8, 8, 2), chapters: 8 };
  assert(g(expand(from2)) === 'Gen 8:2-4', `expanding from 2 takes all of 3-4: ${g(expand(from2))}`);
  assert(g(expand(expand(from2))) === 'Gen 8:2-5', 'then 5');
  assert(g(contract(expand(expand(from2)))) === 'Gen 8:2-4', 'contracting 5 goes back to 4, not 3');
  const anchored = { ...open(gen8, 8, 3), chapters: 8 };
  assert(g(anchored) === 'Gen 8:3-4', `a combined anchor reads 3-4: ${g(anchored)}`);
  assert(copyText('Genesis', selected(anchored), 'ncv') === 'Genesis 8:3-4 (NCV)\n3-4 c', 'copied as 3-4');
  const num7 = [...makeVerses(1, 11), { verse: 12, verseEnd: 83, text: 'gifts' }, ...makeVerses(84, 89)];
  const n = expand(open(new Map([[1, num7]]), 1, 11));
  assert(rangeReference('Num', selected(n)) === 'Num 1:11-83', 'Numbers 7: one step covers 12-83');
  assert(lastVerseInChapter([...makeVerses(1, 25), { verse: 26, verseEnd: 27, text: 'z' }]) === 27, '2 Chr 35 ends at 27');
  assert(lastVerseInChapter([]) === null, 'empty chapter');
}

console.log(`\nVERSE-COPY ${fail === 0 ? 'PASS' : 'FAIL'} ${pass} / ${pass + fail}`);
if (fail > 0) process.exit(1);
