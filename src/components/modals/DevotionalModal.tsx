import { useEffect } from 'react';
import { motion } from 'motion/react';
import { ExternalLink } from 'lucide-react';
import { useTapGuard } from '../../hooks/useOverlayDismiss';
import { closeOverlay } from '../../state/ui';

/** An external devotional: opens the site in a new tab, with a link here in case that was blocked. */
export default function DevotionalModal({ name, url }: { name: string; url: string }) {
  const guardedClose = useTapGuard(closeOverlay);
  useEffect(() => { window.open(url, '_blank', 'noopener,noreferrer'); }, [url]);

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={guardedClose} className="fixed inset-0 bg-black/70 z-[500]" />
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="sf fixed inset-x-4 top-[28%] sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[420px] z-[510] p-6 flex flex-col gap-2.5 shadow-2xl"
      >
        <h2 className="display d-section text-balance">{name}</h2>
        <p className="text-[16px] font-medium sf-mut mb-3">It opened in your browser. If it didn’t, use this button.</p>
        <a href={url} target="_blank" rel="noopener noreferrer" className="btn w-full"><ExternalLink size={18} /> Open in browser</a>
        <button onClick={guardedClose} className="btn btn-minus w-full">Close</button>
      </motion.div>
    </>
  );
}
