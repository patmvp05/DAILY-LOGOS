import { AnimatePresence, motion } from 'motion/react';
import { useTapGuard } from '../hooks/useOverlayDismiss';
import { closeConfirm, useUi, type Confirm } from '../state/ui';

/**
 * Always mounted, so the ghost-click grace is re-armed on every open (keyed on
 * the confirm itself) rather than once at boot. Guarding the confirm matters
 * most: this dialog stands in front of Reset Progress.
 */
export function ConfirmDialog() {
  const { confirm } = useUi();
  const guardedCancel = useTapGuard(closeConfirm, confirm);
  const guardedConfirm = useTapGuard(() => { confirm?.onConfirm?.(); closeConfirm(); }, confirm);
  return (
    <AnimatePresence>
      {confirm && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={guardedCancel} className="absolute inset-0 bg-black/70" />
          <Dialog confirm={confirm} onCancel={guardedCancel} onConfirm={guardedConfirm} />
        </div>
      )}
    </AnimatePresence>
  );
}

function Dialog({ confirm, onCancel, onConfirm }: { confirm: Confirm; onCancel: () => void; onConfirm: () => void }) {
  const label = confirm.confirmLabel ?? 'Confirm';
  const button = `btn flex-1 ${confirm.tone === 'info' ? '' : 'btn-danger'}`;
  return (
    <motion.div
      role="alertdialog"
      aria-label={confirm.title}
      initial={{ opacity: 0, scale: 0.95, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: 20 }}
      className="sf relative w-full max-w-sm p-6 shadow-2xl"
    >
      <h2 className="display d-section text-balance">{confirm.title}</h2>
      <p className="sf-mut text-[16px] font-medium leading-relaxed mt-2 mb-6 whitespace-pre-wrap">{confirm.message}</p>
      <div className="flex gap-2.5">
        <button onClick={onCancel} className="btn btn-minus flex-1">Cancel</button>
        {confirm.href
          ? <a href={confirm.href} target="_blank" rel="noreferrer" onClick={onCancel} className={button}>{label}</a>
          : <button onClick={onConfirm} className={button}>{label}</button>}
      </div>
    </motion.div>
  );
}
