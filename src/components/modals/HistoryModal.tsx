import { Ghost } from 'lucide-react';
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

function Entry({ entry }: { entry: HistoryEntry }) {
  return (
    <div className="group relative pl-10">
      <div className="absolute left-px top-4 w-2 h-2 rounded-full ring-4 ring-[var(--bg-primary)] group-hover:scale-125 transition-transform z-10 bg-[var(--text-secondary)]" />
      <div className="p-5 border border-[var(--border-color)] transition-all rounded-[16px] bg-[var(--bg-secondary)] group-hover:border-brand shadow-sm">
        <div className="flex justify-between items-baseline mb-1">
          <p className="text-[11px] uppercase tracking-widest font-bold text-[var(--text-secondary)]">{entry.categoryName}</p>
          <span className="text-[11px] font-bold text-[var(--text-secondary)] tabular-nums">{format(entry.timestampMillis, 'h:mm a')}</span>
        </div>
        <h4 className="text-xl font-bold tracking-tight text-[var(--text-primary)] uppercase">
          {entry.bookName}{entry.chapter > 0 && ` ${entry.chapter}`}
        </h4>
      </div>
    </div>
  );
}

const Empty = () => (
  <div className="h-full flex flex-col items-center justify-center p-12 text-center">
    <div className="w-20 h-20 rounded-full bg-[var(--bg-secondary)] flex items-center justify-center mb-6 text-[var(--text-secondary)]">
      <Ghost size={32} />
    </div>
    <h4 className="text-sm font-bold uppercase tracking-widest mb-2 text-[var(--text-primary)]">Nothing to show</h4>
    <p className="text-xs text-[var(--text-secondary)] max-w-[200px]">Your reading activity will appear here once you complete a chapter.</p>
  </div>
);

export default function HistoryModal() {
  const { history } = useAppState();
  return (
    <SidePanel eyebrow="Reading Logs" title="Timeline">
      {history.length === 0 && <Empty />}
      <div className="space-y-8">
        {byDay(history).map(([day, entries]) => (
          <div key={day} className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="h-px flex-1 bg-gray-100 dark:bg-zinc-800" />
              <span className="text-[10px] uppercase font-black tracking-[0.2em] text-gray-400 whitespace-nowrap tabular-nums">
                {format(parseISO(day), 'EEEE, MMMM dd')}
              </span>
              <div className="h-px flex-1 bg-gray-100 dark:bg-zinc-800" />
            </div>
            <div className="relative pl-0.5 space-y-6">
              <div className="absolute left-[3px] top-4 bottom-4 w-px bg-[var(--border-color)]" />
              {entries.map((e) => <Entry key={e.id} entry={e} />)}
            </div>
          </div>
        ))}
      </div>
    </SidePanel>
  );
}
