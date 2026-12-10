import React from 'react';
import { RefreshCw } from 'lucide-react';
import { attemptChunkReload, clearAutoReloaded, isStaleChunkError } from '../lib/chunkRecovery';
import { logDiagnostic } from '../lib/diagnostics';

interface Props {
  children: React.ReactNode;
  /** Which part of the app this wraps, for the diagnostic log. */
  label: string;
  /** A bottom banner instead of a page block, for a subtree that normally draws nothing (the modals). */
  banner?: boolean;
}

const retry = () => {
  clearAutoReloaded();
  window.location.reload();
};

/**
 * Without a boundary React unmounts everything on a render error, so a lazy
 * chunk deleted by a deploy was a white screen with no way back. A class:
 * render errors can't be caught with hooks.
 */
export class ErrorBoundary extends React.Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    logDiagnostic('render', 'error', `${this.props.label} failed to render`, {
      message: error.message,
      stale: isStaleChunkError(error),
      componentStack: info.componentStack?.slice(0, 600),
    });
    // Once per session (a reload loop is worse than the error); after that the fallback shows.
    if (isStaleChunkError(error)) attemptChunkReload();
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const stale = isStaleChunkError(error);
    return (
      <div className={this.props.banner
        ? 'fixed bottom-0 inset-x-0 z-[900] px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex items-center gap-4 bg-[var(--bg-primary)] border-t border-[var(--border-color)] shadow-2xl'
        : 'min-h-[60vh] flex flex-col items-center justify-center text-center px-8 gap-4'}
      >
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-primary)]">
            {stale ? 'A new version is ready' : 'Something went wrong'}
          </p>
          <p className="text-sm text-[var(--text-secondary)] max-w-sm leading-snug">
            {stale
              ? 'This tab is running an older build and could not load the rest of it. Reloading picks up the current version.'
              : 'That part of the app stopped unexpectedly. Your reading progress is saved.'}
          </p>
        </div>
        <button onClick={retry} className="min-h-[48px] px-6 shrink-0 font-bold uppercase tracking-widest text-[11px] flex items-center justify-center gap-2 rounded-[18px] bg-[var(--text-primary)] text-[var(--bg-primary)] shadow-sm hover:opacity-90 active:scale-[0.98] transition-all">
          <RefreshCw size={15} /> Reload
        </button>
      </div>
    );
  }
}
