import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check, Info } from 'lucide-react';
import { clearToast, useUi, type Toast as ToastState } from '../state/ui';

const TONE: Record<ToastState['tone'], { className: string; icon: ReactNode }> = {
  success: { className: 'bg-zinc-900/90 dark:bg-white/90 border-zinc-800 dark:border-white/20 text-white dark:text-black', icon: <Check className="w-5 h-5 text-brand" /> },
  info: { className: 'bg-blue-600/90 border-blue-500/20 text-white', icon: <Info className="w-5 h-5" /> },
  error: { className: 'bg-red-600/90 border-red-500/20 text-white', icon: <AlertCircle className="w-5 h-5" /> },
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
            className={`flex items-center gap-3 p-4 rounded-2xl border shadow-2xl backdrop-blur-xl ${TONE[toast.tone].className}`}
          >
            <div className="shrink-0">{TONE[toast.tone].icon}</div>
            <p className="text-xs sm:text-sm font-bold tracking-tight">{toast.message}</p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
