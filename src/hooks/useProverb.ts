import { useEffect, useState } from 'react';
import { getProverb, refetchProverb, type ProverbResponse } from '../lib/proverbCache';
import { resolveBibleVersion } from '../constants';
import { textCheckKey, useTextCheckedAt } from '../lib/textCheckLog';

/** Today's proverb chapter in the selected version. `proverbContent` is null while loading or after a failure. */
export function useProverb(dayOfMonth: number, version?: string) {
  const versionId = resolveBibleVersion(version);
  const key = `${versionId}_${dayOfMonth}`;
  // Kept with the request it answers: a failed load after midnight once left
  // yesterday's chapter on screen under today's heading, marked as checked.
  const [result, setResult] = useState<{ key: string; data: ProverbResponse | null } | null>(null);
  const [retry, setRetry] = useState(0);
  // Re-read when this chapter is downloaded again elsewhere (the dashboard's "Download again").
  const checkedAt = useTextCheckedAt(textCheckKey(versionId, 'Proverbs', dayOfMonth));

  useEffect(() => {
    let live = true;
    getProverb(dayOfMonth, versionId).then(
      (data) => { if (live) setResult({ key, data }); },
      // A failed background re-read keeps the chapter already on screen.
      () => { if (live) setResult((r) => (r?.key === key ? r : { key, data: null })); },
    );
    return () => { live = false; };
  }, [dayOfMonth, versionId, key, retry, checkedAt]);

  const proverbContent = result?.key === key ? result.data : null;

  // A failed load is tried again when the connection comes back.
  const missing = proverbContent === null;
  useEffect(() => {
    if (!missing) return;
    const onOnline = () => { setRetry((n) => n + 1); };
    window.addEventListener('online', onOnline);
    return () => { window.removeEventListener('online', onOnline); };
  }, [missing]);

  /** Skips every saved copy: for a chapter that failed its text check. */
  const reloadProverb = () => {
    setResult(null);
    refetchProverb(dayOfMonth, versionId).then(
      (data) => { setResult({ key, data }); },
      () => { setResult({ key, data: null }); },
    );
  };

  return {
    proverbContent,
    proverbSnippet: proverbContent?.verses.at(0)?.text ?? null,
    isFetchingProverb: result?.key !== key,
    reloadProverb,
  };
}
