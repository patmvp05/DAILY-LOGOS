import { format, parseISO } from 'date-fns';
import { useAppState } from '../../state/store';
import type { HistoryEntry } from '../../types';
import { SidePanel } from '../SidePanel';

/** History is stored newest first, so grouping in order keeps the days newest first too. */
function byDay(history: HistoryEntry[]): [string, HistoryEntry[]][] {
  const days = new Map<string, HistoryEntry[]>();
  for (const h of history) days.set(h.localDate, [...(days.get(h.localDate) ?? []), h]);
  return [...days];
}

function Day({ day, entries }: { day: string; entries: HistoryEntry[] }) {
  return (
    <section>
      <h3 className="display d-section mb-3">{format(parseISO(day), 'EEEE, MMMM d')}</h3>
      <ul className="sf px-5 py-1 divide-y-2 divide-[var(--s-track)]">
        {entries.map((e) => (
          <li key={e.id} className="py-3 flex items-baseline justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-[18px] font-bold leading-snug">{e.bookName}{e.chapter > 0 && ` ${e.chapter}`}</span>
              <span className="block text-[15px] font-medium sf-mut">{e.categoryName}</span>
            </span>
            <span className="shrink-0 text-[15px] font-semibold sf-mut tabular-nums">{format(e.timestampMillis, 'h:mm a')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function HistoryModal() {
  const { history } = useAppState();
  return (
    <SidePanel title="Reading log" note={history.length === 0 ? 'Chapters you read will show up here.' : 'Everything you’ve read, newest first'}>
      <div className="space-y-8">
        {byDay(history).map(([day, entries]) => <Day key={day} day={day} entries={entries} />)}
      </div>
    </SidePanel>
  );
}
