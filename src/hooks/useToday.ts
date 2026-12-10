import { useEffect, useState } from 'react';
import { format } from 'date-fns';

const todayStr = () => format(new Date(), 'yyyy-MM-dd');

/** Today's local date, refreshed after midnight and on returning to the app. */
export function useToday(): string {
  const [today, setToday] = useState(todayStr);
  useEffect(() => {
    const check = () => { setToday(todayStr()); };
    const timer = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return today;
}
