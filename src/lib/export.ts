import { format, parseISO } from 'date-fns';
import type { ProverbJournal } from '../types';

/** Download the old proverb journals as one Markdown file, newest first. */
export function exportJournalsAsMarkdown(journals: ProverbJournal[]): void {
  const entries = [...journals].sort((a, b) => b.date.localeCompare(a.date)).map((j) => [
    `## Proverbs ${j.chapter} - ${format(parseISO(j.date), 'MMM dd, yyyy')}`,
    ...(j.verse ? [`**Highlighted Verse:** ${j.verse}`, ''] : []),
    `**Reflection:**\n${j.content}\n\n---\n`,
  ].join('\n'));
  const md = [`# Daily Logos - Proverb Journals\nExported on: ${format(new Date(), 'PPPP')}\n`, ...entries].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
  a.download = `daily-logos-journals-${format(new Date(), 'yyyy-MM-dd')}.md`;
  a.click();
  URL.revokeObjectURL(a.href);
}
