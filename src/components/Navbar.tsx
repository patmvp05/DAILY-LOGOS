import { lazy, Suspense } from 'react';
import { History, LogIn, Monitor, Moon, Sun, User as UserIcon, type LucideIcon } from 'lucide-react';
import { login, useAuth } from '../hooks/useAuth';
import { useSyncStatus, type SyncStatus } from '../lib/syncStatus';
import { cn } from '../lib/utils';
import { updateSettings, useAppState } from '../state/store';
import { openOverlay } from '../state/ui';
import type { Theme } from '../types';

const WeatherWidget = lazy(() => import('./WeatherWidget'));

const THEMES: Record<Theme, { label: string; Icon: LucideIcon; next: Theme }> = {
  light: { label: 'Light', Icon: Sun, next: 'dark' },
  dark: { label: 'Dark', Icon: Moon, next: 'system' },
  system: { label: 'Auto', Icon: Monitor, next: 'light' },
};

const BADGE: Record<SyncStatus['kind'], { label: string; dot: string }> = {
  idle: { label: 'Online', dot: 'bg-brand opacity-40' },
  offline: { label: 'Offline', dot: 'bg-zinc-400' },
  syncing: { label: 'Syncing', dot: 'bg-brand animate-pulse' },
  synced: { label: 'Synced', dot: 'bg-brand' },
  error: { label: 'Sync Error', dot: 'bg-red-500' },
};

function NavButton({ label, Icon, onClick, title }: { label: string; Icon: LucideIcon; onClick: () => void; title?: string }) {
  return (
    <button onClick={onClick} title={title} className="flex flex-col items-end group p-3 min-w-[44px] min-h-[44px] active:scale-90 transition-transform">
      <p className="text-[10px] uppercase tracking-widest font-bold mb-0.5 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">{label}</p>
      <Icon size={20} className="text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors" />
    </button>
  );
}

function SyncBadge() {
  const sync = useSyncStatus();
  const { label, dot } = BADGE[sync.kind];
  return (
    <div
      title={sync.kind === 'error' ? sync.message : undefined}
      className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-[var(--bg-secondary)] rounded-full border border-[var(--border-color)] shadow-sm"
    >
      <div className={cn('w-1.5 h-1.5 rounded-full', dot)} />
      <p className={cn('text-[9px] font-bold uppercase tracking-widest', sync.kind === 'error' ? 'text-red-500' : 'text-[var(--text-secondary)]')}>{label}</p>
    </div>
  );
}

export function Navbar() {
  const auth = useAuth();
  const theme = THEMES[useAppState().settings.theme];
  const photo = auth.kind === 'signedIn' ? auth.user.photoURL : null;
  return (
    // Below 420pt the bar is wider than the screen: the weather text yields, never the logo.
    <nav className="fixed top-0 left-0 right-0 h-[calc(4rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] bg-[var(--nav-bg)] backdrop-blur-md border-b border-[var(--border-color)] z-50 flex items-center justify-between px-4 sm:px-10 transition-colors duration-300">
      <div className="flex items-center gap-4 lg:gap-8 min-w-0">
        <div className="flex items-center gap-3 shrink-0">
          <img src="/icons/logo.svg" alt="The Daily Logos" width={32} height={32} className="w-8 h-8 max-w-none" />
          <span className="text-xl font-bold tracking-tighter hidden sm:block">The Daily Logos</span>
        </div>
        <Suspense fallback={<div className="w-20 h-8 bg-[var(--bg-secondary)] animate-pulse rounded-full" />}>
          <WeatherWidget />
        </Suspense>
      </div>
      <div className="flex items-center gap-1 sm:gap-6 shrink-0">
        {auth.kind === 'signedIn' && <SyncBadge />}
        {auth.kind === 'signedOut' && (
          <button
            onClick={() => { void login(); }}
            aria-label="Sign in to sync"
            className="flex items-center gap-2 px-3 min-[420px]:px-4 h-10 bg-brand/10 text-brand rounded-full border border-brand/20 active:scale-95"
          >
            <LogIn size={16} />
            <span className="hidden min-[420px]:inline text-[11px] font-bold tracking-wide">Sync</span>
          </button>
        )}
        <NavButton label={theme.label} Icon={theme.Icon} title="Click to cycle the theme" onClick={() => { updateSettings({ theme: theme.next }); }} />
        <NavButton label="Logs" Icon={History} onClick={() => { openOverlay({ kind: 'history' }); }} />
        <button
          onClick={() => { openOverlay({ kind: 'settings' }); }}
          title="Account Settings"
          className="relative w-11 h-11 flex items-center justify-center overflow-hidden shadow-sm rounded-full bg-[var(--bg-tertiary)] border border-[var(--border-color)] text-[var(--text-secondary)] active:scale-95"
        >
          <UserIcon size={20} />
          {photo && (
            <img key={photo} src={photo} alt="" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover" onError={(e) => { e.currentTarget.hidden = true; }} />
          )}
        </button>
      </div>
    </nav>
  );
}
