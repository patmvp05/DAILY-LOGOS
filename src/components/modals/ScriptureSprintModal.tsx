import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Flame, RotateCcw } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { useTapGuard } from '../../hooks/useOverlayDismiss';
import { useToday } from '../../hooks/useToday';
import { cn } from '../../lib/utils';
import { clearSprint, setSprintHour, useAppState } from '../../state/store';
import { askConfirm, closeOverlay, showToast } from '../../state/ui';
import type { SprintHour } from '../../types';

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

function HourCheck({ today, h, done, isNow }: { today: string; h: number; done: boolean; isNow: boolean }) {
  return (
    <button
      type="button"
      onClick={() => { setSprintHour(today, h, { done: !done }); }}
      aria-pressed={done}
      aria-label={`${hourLabel(h)} — mark ${done ? 'unread' : 'read'}`}
      className="flex items-center gap-3 min-h-[44px] shrink-0 group"
    >
      <span className={cn('text-[13px] font-bold tabular-nums w-[76px] text-right transition-colors', isNow ? 'text-brand' : 'text-[var(--text-primary)]', done && 'text-[var(--text-secondary)] opacity-60')}>
        {hourLabel(h)}
      </span>
      <span className={cn(
        'w-[26px] h-[26px] rounded-[8px] border-2 flex items-center justify-center transition-all group-active:scale-90 group-hover:border-brand',
        isNow ? 'border-brand/50 bg-[var(--bg-primary)]' : 'border-[var(--border-color)]',
        done && 'bg-brand border-brand text-white shadow-sm',
      )}>
        {done && <Check size={16} strokeWidth={3.5} />}
      </span>
    </button>
  );
}

function HourRow({ today, h, slot, isNow }: { today: string; h: number; slot: SprintHour | undefined; isNow: boolean }) {
  const done = slot?.done ?? false;
  return (
    <div className={cn('flex items-center gap-3 rounded-[14px] px-2 sm:px-3 py-1.5 transition-colors', isNow && 'bg-brand/10 ring-1 ring-brand/30')}>
      <HourCheck today={today} h={h} done={done} isNow={isNow} />
      <input
        type="text"
        value={slot?.reference ?? ''}
        onChange={(e) => { setSprintHour(today, h, { reference: e.target.value }); }}
        placeholder={isNow ? 'What did you read?' : ''}
        aria-label={`Chapter read at ${hourLabel(h)}`}
        className={cn(
          'flex-1 min-w-0 bg-transparent border-0 border-b px-1 py-2 text-[15px] font-medium outline-none transition-colors focus:border-brand placeholder:text-[var(--text-secondary)] placeholder:opacity-50',
          done ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]',
          isNow ? 'border-brand/30' : 'border-[var(--border-color)]',
        )}
      />
    </div>
  );
}

function Progress({ completed }: { completed: number }) {
  const pct = Math.round((completed / 24) * 100);
  return (
    <div className="px-5 sm:px-8 py-5 border-b border-[var(--border-color)] shrink-0 bg-[var(--bg-secondary)]">
      <div className="flex items-baseline justify-between mb-3">
        <div className="flex items-baseline gap-2">
          <span className={cn('text-[40px] leading-none font-bold tracking-tighter tabular-nums', completed ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] opacity-50')}>{completed}</span>
          <span className="text-sm font-bold uppercase tracking-widest text-[var(--text-secondary)]">of 24 chapters</span>
        </div>
        <span className="text-[11px] font-bold uppercase tracking-widest text-brand tabular-nums">{pct}%</span>
      </div>
      <div className="h-2 w-full rounded-full bg-[var(--bg-tertiary)] overflow-hidden">
        <motion.div className="h-full rounded-full bg-brand" initial={false} animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 200, damping: 30 }} />
      </div>
      <p className="text-[11px] text-[var(--text-secondary)] font-medium mt-3 opacity-80">
        {completed === 24 ? 'All 24 hours complete. Well done.' : 'One chapter every hour, for one full day. Kept separate from your reading plan.'}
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
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={guardedClose} className="fixed inset-0 bg-black/80 backdrop-blur-md z-[500]" />
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="fixed inset-0 sm:inset-4 md:inset-x-auto md:inset-y-8 md:left-1/2 md:-translate-x-1/2 md:w-[620px] md:max-w-[calc(100vw-4rem)] bg-[var(--bg-primary)] z-[510] flex flex-col border border-[var(--border-color)] shadow-2xl sm:rounded-[24px] overflow-hidden"
      >
        <div className="flex justify-between items-center gap-4 px-5 sm:px-8 pb-5 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] border-b border-[var(--border-color)] shrink-0">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center text-white bg-brand shadow-sm shrink-0"><Flame size={22} /></div>
            <div className="min-w-0">
              <h3 className="text-xl sm:text-2xl font-bold uppercase tracking-tighter text-[var(--text-primary)] truncate">24-Hour Sprint</h3>
              <p className="text-[11px] text-[var(--text-secondary)] font-bold uppercase tracking-widest truncate">{format(parseISO(today), 'EEEE, MMMM do')}</p>
            </div>
          </div>
          <button onClick={guardedClose} aria-label="Close sprint" className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:scale-105 transition-transform bg-[var(--text-primary)] text-[var(--bg-primary)] shrink-0">
            <Check size={20} />
          </button>
        </div>
        <Progress completed={completed} />
        <div className="flex-1 overflow-y-auto ios-scroll px-4 sm:px-8 py-4">
          {HOURS.map((h) => (
            <div key={h} ref={h === currentHour ? nowRef : undefined}>
              <HourRow today={today} h={h} slot={slot(h)} isNow={h === currentHour} />
            </div>
          ))}
        </div>
        <div className="px-5 sm:px-8 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[var(--border-color)] shrink-0 flex items-center gap-3">
          <button onClick={guardedClear} disabled={!sprint} className="min-h-[52px] px-5 font-bold uppercase tracking-widest text-[12px] transition-all flex items-center justify-center gap-2 bg-[var(--bg-secondary)] text-[var(--text-primary)] rounded-[18px] active:scale-[0.98] shrink-0 disabled:opacity-40">
            <RotateCcw size={15} /> Clear
          </button>
          <button onClick={guardedClose} className="flex-1 min-h-[52px] font-bold uppercase tracking-widest text-[12px] transition-all flex items-center justify-center gap-2 bg-[var(--text-primary)] text-[var(--bg-primary)] rounded-[18px] shadow-sm hover:opacity-90 active:scale-[0.98]">
            Done <Check size={16} />
          </button>
        </div>
      </motion.div>
    </>
  );
}
