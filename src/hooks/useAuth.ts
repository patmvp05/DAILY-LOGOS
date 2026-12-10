import { useSyncExternalStore } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth, finishRedirectSignIn, signInWithGoogle } from '../lib/firebase';
import { logDiagnostic } from '../lib/diagnostics';
import { showToast } from '../state/ui';

/** Loading lasts until Firebase restores the session, so signed-out UI never flashes. */
export type AuthState = { kind: 'loading' } | { kind: 'signedOut' } | { kind: 'signedIn'; user: User };

let current: AuthState = { kind: 'loading' };
const listeners = new Set<() => void>();

onAuthStateChanged(auth, (user) => {
  current = user ? { kind: 'signedIn', user } : { kind: 'signedOut' };
  logDiagnostic('auth', 'info', `Auth state: ${current.kind}`);
  listeners.forEach((l) => { l(); });
});
finishRedirectSignIn().catch((e: unknown) => { logDiagnostic('auth', 'error', 'Redirect sign-in failed', e); });

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export const useAuth = (): AuthState => useSyncExternalStore(subscribe, () => current);

/** Google sign-in; a failure is shown as a toast. */
export async function login(useRedirect = false): Promise<void> {
  try {
    await signInWithGoogle(useRedirect);
  } catch (e) {
    logDiagnostic('auth', 'error', 'Sign-in failed', e);
    showToast(`Sign-in failed: ${(e as Error).message}`, 'error');
  }
}

export const logout = () => signOut(auth);
