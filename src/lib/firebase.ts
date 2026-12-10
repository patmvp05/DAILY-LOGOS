import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence, connectAuthEmulator, getAuth, getRedirectResult, GoogleAuthProvider,
  setPersistence, signInWithPopup, signInWithRedirect,
} from 'firebase/auth';
import {
  connectFirestoreEmulator, getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence);

// VITE_USE_FIREBASE_EMULATOR=true runs against the local emulator suite, which
// needs a plain in-memory Firestore.
const useEmulator = import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true';

// The persistent cache keeps unsent writes across launches and shows them in
// every snapshot right away, which is what lets a snapshot replace local state.
export const db = useEmulator
  ? getFirestore(app)
  : initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    ignoreUndefinedProperties: true,
  }, firebaseConfig.firestoreDatabaseId);

if (useEmulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

const provider = new GoogleAuthProvider();
const isHomeScreenApp = () => window.matchMedia('(display-mode: standalone)').matches;

/** Home-screen apps can't host popups, and Safari often blocks them: both use a redirect. */
export async function signInWithGoogle(useRedirect: boolean): Promise<void> {
  if (useRedirect || isHomeScreenApp()) return signInWithRedirect(auth, provider);
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') throw error;
    await signInWithRedirect(auth, provider);
  }
}

export const finishRedirectSignIn = () => getRedirectResult(auth);
