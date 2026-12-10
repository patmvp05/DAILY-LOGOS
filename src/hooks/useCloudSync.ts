import { useEffect, useState } from 'react';
import { listenToCloud } from '../lib/cloud';
import { getState, send, setUser } from '../state/store';
import type { AuthState } from './useAuth';

const RETRY_MS = 15000;

/** Keep the signed-in user's data in sync. A failed listener re-subscribes after 15 s. */
export function useCloudSync(auth: AuthState): void {
  const uid = auth.kind === 'signedIn' ? auth.user.uid : null;
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setUser(uid);
    if (!uid) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = listenToCloud(uid, getState, (snapshot) => { send({ type: 'cloud', snapshot }); }, () => {
      timer = setTimeout(() => { setAttempt((n) => n + 1); }, RETRY_MS);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [uid, attempt]);
}
