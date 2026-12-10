import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { usePrefersReducedMotion } from '../hooks/useMediaQuery';
import { useTapGuard } from '../hooks/useOverlayDismiss';
import { closeOverlay } from '../state/ui';

const SPRING = { type: 'spring', stiffness: 380, damping: 30, mass: 0.8 } as const;

/** The right-hand panel shared by Settings, History and the Full Plan. */
export function SidePanel({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children: ReactNode }) {
  const reduced = usePrefersReducedMotion();
  // The panel leaves only a thin strip of backdrop: the ghost click of the tap
  // that opened it lands inside, on the ✓, so both closers are guarded.
  const guardedClose = useTapGuard(closeOverlay);
  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={guardedClose}
        className="fixed inset-0 bg-black/40 backdrop-blur-md sm:backdrop-blur-xl z-[200]"
      />
      <motion.div
        initial={reduced ? { opacity: 0 } : { x: '100%' }}
        animate={reduced ? { opacity: 1 } : { x: 0 }}
        exit={reduced ? { opacity: 0 } : { x: '100%' }}
        transition={reduced ? { duration: 0.2 } : SPRING}
        className="fixed right-0 top-0 bottom-0 w-full max-w-xl bg-[var(--bg-primary)] z-[210] flex flex-col border-l border-[var(--border-color)] shadow-2xl overflow-hidden sm:rounded-l-[24px] pt-[env(safe-area-inset-top)]"
      >
        <div className="flex-1 min-h-0 flex flex-col p-6 sm:p-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="flex justify-between items-center mb-8 sm:mb-12 shrink-0">
            <div>
              <p className="text-[11px] uppercase font-bold tracking-widest text-[var(--text-secondary)] mb-1">{eyebrow}</p>
              <h3 className="text-3xl sm:text-4xl font-bold uppercase tracking-tight text-[var(--text-primary)]">{title}</h3>
            </div>
            <button
              onClick={guardedClose}
              aria-label="Close"
              className="p-3 rounded-full flex items-center justify-center min-w-[44px] min-h-[44px] text-[var(--text-secondary)] hover:text-brand bg-[var(--bg-secondary)] shadow-sm border border-[var(--border-color)]"
            >
              <Check size={24} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto ios-scroll pr-2">{children}</div>
        </div>
      </motion.div>
    </>
  );
}
