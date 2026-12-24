import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { usePrefersReducedMotion } from '../hooks/useMediaQuery';
import { useTapGuard } from '../hooks/useOverlayDismiss';
import { closeOverlay } from '../state/ui';

const SPRING = { type: 'spring', stiffness: 380, damping: 30, mass: 0.8 } as const;

interface Props {
  /** A quiet line under the title. */
  note: string;
  title: string;
  children: ReactNode;
}

/** What slides in, and from where: `x` from the right, `y` from the bottom. */
function Frame({ axis, className, note, title, children }: Props & { axis: 'x' | 'y'; className: string }) {
  const reduced = usePrefersReducedMotion();
  // Little or no backdrop is left on a phone: the ghost click of the tap that
  // opened this lands inside, on the ✓, so both closers are guarded.
  const guardedClose = useTapGuard(closeOverlay);
  const away = reduced ? { opacity: 0 } : { [axis]: '100%' };
  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={guardedClose} className="fixed inset-0 bg-black/60 z-[200]" />
      <motion.div
        initial={away}
        animate={reduced ? { opacity: 1 } : { [axis]: 0 }}
        exit={away}
        transition={reduced ? { duration: 0.2 } : SPRING}
        className={`fixed right-0 bottom-0 z-[210] flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] shadow-2xl overflow-hidden ${className}`}
      >
        <header className="flex justify-between items-start gap-4 px-5 sm:px-8 pt-5 sm:pt-8 pb-5 shrink-0">
          <div className="min-w-0">
            <h2 className="display d-title text-balance">{title}</h2>
            <p className="text-[16px] font-semibold text-[var(--text-secondary)] mt-1.5">{note}</p>
          </div>
          <button onClick={guardedClose} aria-label="Close" className="btn btn-round w-12 min-h-0 h-12"><Check size={24} strokeWidth={2.8} /></button>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto ios-scroll px-5 sm:px-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</div>
      </motion.div>
    </>
  );
}

/** The right-hand panel shared by Settings, History and the Full Plan. */
export function SidePanel(props: Props) {
  return <Frame axis="x" className="top-0 w-full max-w-xl pt-[env(safe-area-inset-top)] sm:rounded-l-[var(--r-card)]" {...props} />;
}

/** The bottom sheet shared by the book picker and the Book Finished sheet. */
export function Sheet(props: Props) {
  return <Frame axis="y" className="left-0 max-h-[88vh] rounded-t-[var(--r-card)]" {...props} />;
}
