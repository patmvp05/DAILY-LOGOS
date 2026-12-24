import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { format } from 'date-fns';

/** Asks for the plan's start date on first run. */
export function Onboarding({ onComplete }: { onComplete: (startDate: string) => void }) {
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  // Local noon, not `new Date("yyyy-MM-dd")` (UTC midnight), which is the day before west of UTC.
  const begin = () => {
    const [y, m, d] = date.split('-').map(Number);
    onComplete(new Date(y, m - 1, d, 12).toISOString());
  };
  return (
    <div className="max-w-md mx-auto px-5 py-10">
      <h1 className="display d-title">Welcome to The Daily Logos</h1>
      <p className="text-[18px] font-medium text-[var(--text-secondary)] mt-3 mb-7">Read the whole Bible, a little from every part each day. When did you start, or when will you?</p>
      <div className="sf sf-hot p-5">
        <label htmlFor="start-date" className="block text-[16px] font-bold mb-2">Start date</label>
        <input id="start-date" type="date" value={date} onChange={(e) => { setDate(e.target.value); }} className="field mb-3" />
        <button type="button" onClick={begin} className="btn btn-plus w-full text-[18px]">Start reading <ArrowRight size={20} strokeWidth={2.6} /></button>
      </div>
      <p className="text-[15px] font-medium text-[var(--text-secondary)] mt-4">You can change this later in Settings.</p>
    </div>
  );
}
