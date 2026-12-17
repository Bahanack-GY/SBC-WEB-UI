import { useEffect, useId, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useAnnouncementPopup } from '../../hooks/useAnnouncementPopup';
import { useTour } from '../common/TourProvider';

/**
 * The popup of an admin announcement (admin « Annonces »): shown once to each
 * member it is for, the next time they open the app. « Découvrir » opens the
 * page the admin chose; an announcement with no page only closes. It waits for
 * the guided tour of a first visit to end: both at once could not be read.
 */
export default function AnnouncementPopup() {
  const navigate = useNavigate();
  const { announcement: waiting, close } = useAnnouncementPopup();
  const { tourBusy } = useTour();
  const announcement = tourBusy ? null : waiting;
  const titleId = useId();
  const bodyId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  const id = announcement?.id;

  useEffect(() => {
    if (!id) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(false); };
    window.addEventListener('keydown', onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = before;
    };
  }, [id]);

  // « Accueil » is the default page: a button leading there would do nothing for someone already home.
  const target = announcement?.url && announcement.url !== '/' ? announcement.url : null;

  return (
    <AnimatePresence>
      {announcement && (
        <motion.div
          key={announcement.id}
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-ink/60 p-3"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={bodyId}
            tabIndex={-1}
            className="w-full max-w-md max-h-[85vh] flex flex-col bg-surface border border-border rounded-card outline-none"
            initial={{ y: 40 }}
            animate={{ y: 0 }}
            exit={{ y: 40 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
          >
            <div className="flex-1 overflow-y-auto p-5 pb-0">
              <img src="/logo-sbc.png" alt="" className="h-12 w-auto" />
              <h2 id={titleId} className="mt-4 text-xl font-bold text-ink text-balance break-words">{announcement.title}</h2>
              <p id={bodyId} className="mt-2 text-base text-ink-2 whitespace-pre-line break-words">{announcement.body}</p>
            </div>
            <div className="flex gap-2 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
              {target ? (
                <>
                  <button type="button" onClick={() => close(false)} className="flex-1 h-12 rounded-pill bg-surface-2 text-ink font-semibold">
                    Fermer
                  </button>
                  <button type="button" onClick={() => { close(true); navigate(target); }} className="flex-1 h-12 rounded-pill bg-primary text-white font-semibold">
                    {announcement.cta}
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => close(false)} className="flex-1 h-12 rounded-pill bg-primary text-white font-semibold">
                  J’ai compris
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
