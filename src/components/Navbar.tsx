import { lazy, Suspense } from 'react';
import { Cloud, CloudAlert, CloudCheck, CloudOff, History, LogIn, Monitor, Moon, RefreshCw, Sun, User as UserIcon, type LucideIcon } from 'lucide-react';
import { login, useAuth } from '../hooks/useAuth';
import { useSyncStatus, type SyncStatus } from '../lib/syncStatus';
import { updateSettings, useAppState } from '../state/store';
import { openOverlay } from '../state/ui';
import type { Theme } from '../types';

const WeatherWidget = lazy(() => import('./WeatherWidget'));

const THEMES: Record<Theme, { label: string; Icon: LucideIcon; next: Theme }> = {
  light: { label: 'Light', Icon: Sun, next: 'dark' },
  dark: { label: 'Dark', Icon: Moon, next: 'system' },
  system: { label: 'Automatic', Icon: Monitor, next: 'light' },
};

const SYNC: Record<SyncStatus['kind'], { label: string; Icon: LucideIcon; tone?: string }> = {
  idle: { label: 'Online', Icon: Cloud },
  offline: { label: 'Offline: changes are kept on this device', Icon: CloudOff },
  syncing: { label: 'Syncing', Icon: RefreshCw, tone: 'animate-spin' },
  synced: { label: 'Synced', Icon: CloudCheck },
  error: { label: 'Sync error', Icon: CloudAlert, tone: 'text-[var(--danger)]' },
};

const ICON_BUTTON = 'w-11 h-11 flex items-center justify-center active:scale-90 transition-transform';

/** Sync state at a glance; tapping it opens Settings, which spells it out. */
function SyncButton() {
  const { label, Icon, tone } = SYNC[useSyncStatus().kind];
  return (
    <button onClick={() => { openOverlay({ kind: 'settings' }); }} title={label} aria-label={label} className={ICON_BUTTON}>
      <Icon size={22} className={tone} />
    </button>
  );
}

export function Navbar() {
  const auth = useAuth();
  const { label, Icon, next } = THEMES[useAppState().settings.theme];
  const photo = auth.kind === 'signedIn' ? auth.user.photoURL : null;
  return (
    <nav className="fixed top-0 left-0 right-0 h-[calc(4rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] bg-[var(--bg-primary)] z-50 flex items-center justify-between gap-2 px-3.5 sm:px-8">
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        <img src="/icons/logo-mark.svg" alt="The Daily Logos" width={40} height={40} className="w-10 h-10 max-w-none shrink-0" />
        <span className="display d-section hidden md:block shrink-0">The Daily Logos</span>
        <Suspense fallback={null}><WeatherWidget /></Suspense>
      </div>
      <div className="flex items-center shrink-0">
        {auth.kind === 'signedIn' && <SyncButton />}
        {auth.kind === 'signedOut' && (
          <button onClick={() => { void login(); }} aria-label="Sign in to sync" title="Sign in to sync" className={ICON_BUTTON}><LogIn size={22} /></button>
        )}
        <button onClick={() => { updateSettings({ theme: next }); }} title={`${label}. Tap to change`} aria-label={`Light or dark: ${label}`} className={ICON_BUTTON}><Icon size={22} /></button>
        <button onClick={() => { openOverlay({ kind: 'history' }); }} title="Reading log" aria-label="Reading log" className={ICON_BUTTON}><History size={22} /></button>
        <button onClick={() => { openOverlay({ kind: 'settings' }); }} title="Settings" aria-label="Settings" className={ICON_BUTTON}>
          <span className="relative w-9 h-9 flex items-center justify-center overflow-hidden rounded-[var(--r-round)] bg-[var(--bg-secondary)]">
            <UserIcon size={20} />
            {photo && (
              <img key={photo} src={photo} alt="" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover" onError={(e) => { e.currentTarget.hidden = true; }} />
            )}
          </span>
        </button>
      </div>
    </nav>
  );
}
