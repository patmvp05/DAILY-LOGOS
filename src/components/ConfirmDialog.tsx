import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Trash2 } from 'lucide-react';
import { useTapGuard } from '../hooks/useOverlayDismiss';
import { closeConfirm, useUi, type Confirm } from '../state/ui';

const TONE = {
  danger: { Icon: Trash2, button: 'bg-red-600 hover:bg-red-500 shadow-[0_0_20px_rgba(220,38,38,0.3)]', icon: 'bg-red-500/10 border-red-500/20 text-red-500' },
  info: { Icon: AlertCircle, button: 'bg-blue-600 hover:bg-blue-500 shadow-[0_0_20px_rgba(37,99,235,0.3)]', icon: 'bg-blue-500/10 border-blue-500/20 text-blue-500' },
} as const;

const BUTTON = 'flex-1 py-3 px-4 rounded-xl font-bold text-sm transition-all text-white cursor-pointer select-none flex items-center justify-center';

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
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={guardedCancel} className="absolute inset-0 bg-black/80 backdrop-blur-sm" />
          <Dialog confirm={confirm} onCancel={guardedCancel} onConfirm={guardedConfirm} />
        </div>
      )}
    </AnimatePresence>
  );
}

function Dialog({ confirm, onCancel, onConfirm }: { confirm: Confirm; onCancel: () => void; onConfirm: () => void }) {
  const tone = TONE[confirm.tone ?? 'danger'];
  const label = confirm.confirmLabel ?? 'Confirm';
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: 20 }}
      className="relative w-full max-w-sm bg-[#111] border border-white/10 rounded-2xl p-6 shadow-2xl overflow-hidden"
    >
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 border ${tone.icon}`}>
        <tone.Icon className="w-6 h-6" />
      </div>
      <h3 className="text-xl font-black text-white tracking-tight mb-2">{confirm.title}</h3>
      <p className="text-gray-400 text-sm leading-relaxed mb-6 whitespace-pre-wrap">{confirm.message}</p>
      <div className="flex gap-3">
        <button onClick={onCancel} className="flex-1 py-3 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-sm transition-colors border border-white/5 cursor-pointer">
          Cancel
        </button>
        {confirm.href ? (
          <a href={confirm.href} target="_blank" rel="noreferrer" onClick={onCancel} className={`${BUTTON} ${tone.button}`}>{label}</a>
        ) : (
          <button onClick={onConfirm} className={`${BUTTON} ${tone.button}`}>{label}</button>
        )}
      </div>
    </motion.div>
  );
}
