import { useEffect } from 'react';
import { motion } from 'motion/react';
import { Check, ExternalLink } from 'lucide-react';
import { useTapGuard } from '../../hooks/useOverlayDismiss';
import { closeOverlay } from '../../state/ui';

/** An external devotional: opens the site in a new tab, with a link here in case that was blocked. */
export default function DevotionalModal({ name, url }: { name: string; url: string }) {
  const guardedClose = useTapGuard(closeOverlay);
  useEffect(() => { window.open(url, '_blank', 'noopener,noreferrer'); }, [url]);

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={guardedClose} className="fixed inset-0 bg-black/80 backdrop-blur-md z-[500]" />
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="fixed inset-x-4 top-[30%] md:inset-x-[25%] bg-[var(--bg-primary)] z-[510] p-8 sm:p-10 flex flex-col items-center text-center gap-6 border border-[var(--border-color)] shadow-2xl rounded-[24px]"
      >
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-brand text-white shadow-sm"><ExternalLink size={28} /></div>
        <div>
          <h3 className="text-xl font-bold uppercase tracking-tighter text-[var(--text-primary)] mb-2">{name}</h3>
          <p className="text-[11px] text-[var(--text-secondary)] font-bold uppercase tracking-widest">Opens in your browser</p>
        </div>
        <a href={url} target="_blank" rel="noopener noreferrer" className="w-full p-4 font-bold uppercase tracking-widest text-[11px] transition-all flex items-center justify-center gap-2 bg-brand text-white rounded-[16px] shadow-sm hover:opacity-90 active:scale-95">
          <ExternalLink size={14} /> Open in Browser
        </a>
        <button onClick={guardedClose} className="w-full p-4 font-bold uppercase tracking-widest text-[11px] transition-all flex items-center justify-center gap-2 rounded-[16px] bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] shadow-sm hover:bg-[var(--bg-tertiary)] active:scale-95">
          <Check size={14} /> Close
        </button>
      </motion.div>
    </>
  );
}
