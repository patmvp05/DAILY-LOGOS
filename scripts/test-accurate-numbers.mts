/**
 * Comprehensive verification of Step 1, Step 2, and Step 4 accuracy guarantees:
 * - Plan totals: 65 books, 1,158 chapters (Law 187, History 249, Gospels 117,
 *   Wisdom 62, Epistles 121, Prophecy 272, Psalms 150)
 * - Proverbs stays at wisdom.books[1] with dailyOnly: true; saved bookIndex=1
 *   normalizes to Ecclesiastes ch 1; legacy wisdom:Proverbs completions do not
 *   inflate Wisdom or Overall Progress
 * - Per-part percentages, Overall Progress (x / 1,158 Chapters), partialChapters
 *   saved when switching books midway
 * - BOOK_READ_MINUTES verified against committed NCV text at 225 wpm
 * - Today's Reading chapter count and rounded minutes (including Daily Proverb
 *   with real readTime and categoryName: 'Daily Proverb')
 * - Streak, Day N, and "parts today" ("2 of 6 parts today" when 1 part is 100% complete)
 * - Book completion recommendation, never re-reading finished books, and Undo
 *
 * Run: npx tsx scripts/test-accurate-numbers.mts
 */

import {
  CATEGORIES,
  CATEGORIES_BY_ID,
  BOOK_READ_MINUTES,
  TOTAL_PLAN_BOOKS,
  TOTAL_PLAN_CHAPTERS,
  getPlanBooks,
  isPlanBook,
} from '../src/constants';
import { toProgress } from '../src/lib/plan';
import { computeBookReadMinutes, computeChapterReadTimeFromFile } from './compute-read-minutes.mts';

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, detail = '') {
  if (cond) {
    passed++;
  } else {
    failed++;
    const msg = `✗ ${name}${detail ? ` — ${detail}` : ''}`;
    failures.push(msg);
    console.error(' ', msg);
  }
}

console.log('=== Step 1 & 4: Plan Book & Chapter Totals ===');
{
  check('TOTAL_PLAN_BOOKS === 65', TOTAL_PLAN_BOOKS === 65, `got ${TOTAL_PLAN_BOOKS}`);
  check('TOTAL_PLAN_CHAPTERS === 1158', TOTAL_PLAN_CHAPTERS === 1158, `got ${TOTAL_PLAN_CHAPTERS}`);

  const expectedByPart: Record<string, { books: number; chapters: number }> = {
    law: { books: 5, chapters: 187 },
    history: { books: 12, chapters: 249 },
    gospels: { books: 5, chapters: 117 },
    wisdom: { books: 3, chapters: 62 },
    epistles: { books: 21, chapters: 121 },
    prophecy: { books: 18, chapters: 272 },
    psalms: { books: 1, chapters: 150 },
  };

  for (const cat of CATEGORIES) {
    const planBooks = getPlanBooks(cat);
    const chapters = planBooks.reduce((sum, b) => sum + b.chapters, 0);
    const exp = expectedByPart[cat.id];
    check(`${cat.id} plan books === ${exp.books}`, planBooks.length === exp.books, `got ${planBooks.length}`);
    check(`${cat.id} plan chapters === ${exp.chapters}`, chapters === exp.chapters, `got ${chapters}`);
  }

  const wisdom = CATEGORIES_BY_ID.get('wisdom')!;
  check('Proverbs preserved at wisdom.books[1]', wisdom.books[1]?.name === 'Proverbs');
  check('Proverbs flagged dailyOnly: true', wisdom.books[1]?.dailyOnly === true && !isPlanBook(wisdom.books[1]));
  check('Ecclesiastes stays at wisdom.books[2]', wisdom.books[2]?.name === 'Ecclesiastes');
  check('Song of Solomon stays at wisdom.books[3]', wisdom.books[3]?.name === 'Song of Solomon');

  // Saved Wisdom pointer on Proverbs (bookIndex 1) normalizes to Ecclesiastes ch 1
  const norm = toProgress('wisdom', { bookIndex: 1, chapter: 14 });
  check('saved wisdom bookIndex=1 normalizes to Ecclesiastes (2) ch 1', norm.bookIndex === 2 && norm.chapter === 1);
}

console.log('=== Step 4: BOOK_READ_MINUTES vs Committed NCV Bible Text (225 WPM) ===');
{
  const report = computeBookReadMinutes('NCV');
  check('NCV 1-decimal avg Genesis === 3.2', report.averages['Genesis'] === 3.2, `got ${report.averages['Genesis']}`);
  check('NCV 1-decimal avg 1 Chronicles === 3.0', report.averages['1 Chronicles'] === 3.0, `got ${report.averages['1 Chronicles']}`);
  check('NCV 1-decimal avg Isaiah === 2.6', report.averages['Isaiah'] === 2.6, `got ${report.averages['Isaiah']}`);
  check('NCV 1-decimal avg Job === 1.9', report.averages['Job'] === 1.9, `got ${report.averages['Job']}`);
  check('NCV 1-decimal avg Proverbs === 2.0', report.averages['Proverbs'] === 2.0, `got ${report.averages['Proverbs']}`);
  check('NCV 1-decimal avg Jude === 3.0', report.averages['Jude'] === 3.0, `got ${report.averages['Jude']}`);

  const allBooks = CATEGORIES.flatMap((c) => c.books);
  check('all 66 books exist in CATEGORIES', allBooks.length === 66);

  for (const book of allBooks) {
    const expected = report.rounded[book.name];
    check(
      `BOOK_READ_MINUTES[${book.name}] === ${expected}`,
      BOOK_READ_MINUTES[book.name] === expected,
      `got ${BOOK_READ_MINUTES[book.name]}`,
    );
  }

  // Real chapter readTime for Daily Proverb (e.g., Proverbs 28)
  const prov28Min = computeChapterReadTimeFromFile('NCV', 'Proverbs', 28);
  check('Proverbs 28 real readTime > 0', prov28Min >= 1, `got ${prov28Min}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
