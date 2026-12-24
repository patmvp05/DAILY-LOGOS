import React, { useEffect, useLayoutEffect } from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { Onboarding } from './components/Onboarding';
import { Toast } from './components/Toast';
import { useAuth } from './hooks/useAuth';
import { useBackgroundWork } from './hooks/useBackgroundWork';
import { useCloudSync } from './hooks/useCloudSync';
import { usePrefersDark } from './hooks/useMediaQuery';
import { useScrollLock } from './hooks/useScrollLock';
import { setBusy } from './lib/appUpdate';
import { useSyncStatus } from './lib/syncStatus';
import { updateSettings, useAppState } from './state/store';
import { closeOverlay, useUi } from './state/ui';

const Dashboard = React.lazy(() => import('./components/Dashboard'));
const AppModals = React.lazy(() => import('./components/AppModals'));

const Spinner = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
  </div>
);

export default function App() {
  const state = useAppState();
  const { overlay, confirm } = useUi();
  const auth = useAuth();
  const sync = useSyncStatus();
  const prefersDark = usePrefersDark();
  const dark = state.settings.theme === 'dark' || (state.settings.theme === 'system' && prefersDark);

  useCloudSync(auth);
  useBackgroundWork(state);
  useScrollLock(overlay !== null);
  const busy = overlay !== null || confirm !== null;
  useEffect(() => { setBusy(busy); }, [busy]);

  // Layout effect: the first paint already has the right look.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    root.classList.toggle('light', !dark);
    root.dataset.style = state.settings.style;
  }, [dark, state.settings.style]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeOverlay(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); };
  }, []);

  // Signed in, wait for the cloud's copy of the start date before asking for one.
  const settled = auth.kind === 'signedOut' || (auth.kind === 'signedIn' && sync.kind !== 'idle');
  const needsOnboarding = settled && !state.settings.startDate;

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <Navbar />
      <main className="pt-20 pb-20">
        {needsOnboarding ? (
          <Onboarding onComplete={(startDate) => { updateSettings({ startDate }); }} />
        ) : (
          <ErrorBoundary label="Dashboard">
            <React.Suspense fallback={<Spinner />}><Dashboard /></React.Suspense>
          </ErrorBoundary>
        )}
      </main>
      {/* Separate boundary: a modal chunk that fails to load must not take the dashboard down. */}
      <ErrorBoundary label="Modals" banner>
        <React.Suspense fallback={null}><AppModals /></React.Suspense>
      </ErrorBoundary>
      <ConfirmDialog />
      <Toast />
    </div>
  );
}
