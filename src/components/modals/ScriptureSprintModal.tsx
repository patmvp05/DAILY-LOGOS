import { useEffect, useRef, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { useTapGuard } from '../../hooks/useOverlayDismiss';
import { useToday } from '../../hooks/useToday';
import { cn } from '../../lib/utils';
import { clearSprint, setSprintHour, useAppState } from '../../state/store';
import { askConfirm, closeOverlay, showToast } from '../../state/ui';
import type { SprintHour } from '../../types';
import { ReaderWindow } from './ReaderModal';

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const hourLabel = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`;

function useCurrentHour(): number {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const id = setInterval(() => { setHour(new Date().getHours()); }, 60_000);
    return () => { clearInterval(id); };
  }, []);
  return hour;
}

function Tick({ done }: { done: boolean }) {
  return (
    <span className={cn('w-8 h-8 rounded-[10px] flex items-center justify-center', done ? 'bg-brand text-on-brand' : 'border-[3px] border-[var(--bg-tertiary)]')}>
      {done && <Check size={20} strokeWidth={3.6} />}
    </span>
  );
}

function HourRow({ today, h, slot, isNow }: { today: string; h: number; slot: SprintHour | undefined; isNow: boolean }) {
  const done = slot?.done ?? false;
  return (
    <div className={cn('flex items-center gap-3 px-3 py-1 rounded-[var(--r-tile)]', isNow && 'bg-[var(--bg-secondary)]')}>
      <button
        type="button"
        onClick={() => { setSprintHour(today, h, { done: !done }); }}
        aria-pressed={done}
        aria-label={`${hourLabel(h)}, mark ${done ? 'unread' : 'read'}`}
        className="flex items-center gap-3 min-h-[48px] shrink-0"
      >
        <span className={cn('w-[84px] text-right text-[16px] font-bold tabular-nums', done && 'text-[var(--text-secondary)]')}>{hourLabel(h)}</span>
        <Tick done={done} />
      </button>
      <input
        type="text"
        value={slot?.reference ?? ''}
        onChange={(e) => { setSprintHour(today, h, { reference: e.target.value }); }}
        placeholder={isNow ? 'What did you read?' : ''}
        aria-label={`Chapter read at ${hourLabel(h)}`}
        className="flex-1 min-w-0 bg-transparent border-b-2 border-[var(--bg-tertiary)] px-1 py-2 text-[16px] font-medium outline-none focus:border-accent placeholder:text-[var(--text-secondary)]"
      />
    </div>
  );
}

function Progress({ completed }: { completed: number }) {
  return (
    <div className="sf sf-today m-3.5 mb-0 p-5 shrink-0">
      <p className="flex items-end gap-2.5">
        <span className="display d-figure">{completed}</span>
        <span className="text-[16px] font-bold leading-[1.15] sf-mut">of 24<br />chapters</span>
      </p>
      <div className="h-3 mt-4 rounded-full bg-[var(--s-track)] overflow-hidden">
        <div className="h-full rounded-full bg-[var(--s-fill)] transition-[width] duration-500" style={{ width: `${(completed / 24) * 100}%` }} />
      </div>
      <p className="text-[15px] font-medium sf-mut mt-3">
        {completed === 24 ? 'All 24 hours complete. Well done.' : 'One chapter an hour for a full day, kept separate from your plan.'}
      </p>
    </div>
  );
}

/** The 24-hour sprint: one chapter an hour for today. Never touches the plan. */
export default function ScriptureSprintModal() {
  const today = useToday();
  const sprint = useAppState().scriptureSprints.find((s) => s.date === today);
  // `hours` is sparse: an hour never touched has no entry.
  const slot = (h: number): SprintHour | undefined => sprint?.hours[h];
  const completed = HOURS.filter((h) => slot(h)?.done).length;
  const currentHour = useCurrentHour();
  const nowRef = useRef<HTMLDivElement>(null);
  // Land on "now", not 12 AM.
  useEffect(() => { nowRef.current?.scrollIntoView({ block: 'center' }); }, []);

  // Full-bleed on a phone: the ghost click of the opening tap lands inside, so
  // closing and the destructive Clear are guarded.
  const guardedClose = useTapGuard(closeOverlay);
  const guardedClear = useTapGuard(() => {
    askConfirm({
      title: 'Clear this sprint',
      message: `This clears all ${completed} checked hour${completed === 1 ? '' : 's'} for today, on every device. Your reading plan and stats are untouched.`,
      onConfirm: () => { clearSprint(today); showToast('Sprint cleared'); },
    });
  });

  return (
    <ReaderWindow testId="sprint-modal" close="done" title="24-Hour Sprint" subtitle={format(parseISO(today), 'EEEE, MMMM d')} onClose={closeOverlay}>
      <Progress completed={completed} />
      <div className="flex-1 overflow-y-auto ios-scroll px-2 sm:px-6 py-4">
        {HOURS.map((h) => (
          <div key={h} ref={h === currentHour ? nowRef : undefined}>
            <HourRow today={today} h={h} slot={slot(h)} isNow={h === currentHour} />
          </div>
        ))}
      </div>
      <div className="px-4 sm:px-8 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shrink-0 flex items-center gap-2.5">
        <button onClick={guardedClear} disabled={!sprint} className="btn btn-quiet"><RotateCcw size={18} /> Clear</button>
        <button onClick={guardedClose} className="btn flex-1">Done</button>
      </div>
    </ReaderWindow>
  );
}
