import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check, Info } from 'lucide-react';
import { clearToast, useUi, type Toast as ToastState } from '../state/ui';

const TONE: Record<ToastState['tone'], { className: string; icon: ReactNode }> = {
  success: { className: 'bg-brand text-on-brand', icon: <Check size={22} strokeWidth={3} /> },
  info: { className: 'bg-[var(--text-primary)] text-[var(--bg-primary)]', icon: <Info size={22} /> },
  error: { className: 'bg-[#c81e1e] text-white', icon: <AlertCircle size={22} /> },
};

export function Toast() {
  const { toast } = useUi();
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(clearToast, 3000);
    return () => { clearTimeout(timer); };
  }, [toast]);

  return (
    <AnimatePresence>
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[1100] w-full max-w-xs px-4 pb-[env(safe-area-inset-bottom)]">
          <motion.div
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className={`flex items-center gap-3 p-4 rounded-[var(--r-tile)] shadow-2xl ${TONE[toast.tone].className}`}
          >
            <div className="shrink-0">{TONE[toast.tone].icon}</div>
            <p className="text-[16px] font-bold leading-snug">{toast.message}</p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
