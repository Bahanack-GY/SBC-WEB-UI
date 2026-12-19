import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon, Download01Icon, Loading03Icon, Share08Icon } from '@hugeicons/core-free-icons';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'motion/react';
import { adsItemMotion } from './AdsScreen';
import { sbcApiService } from '../../services/SBCApiService';

export interface FreeAdToShare {
  _id: string;
  title: string;
  description?: string;
  categoryLabel: string;
  mediaFileId: string;
  mediaType: 'image' | 'video';
  contactPhone?: string;
  endsAt?: string;
  shareUrl: string;
  shareCaption: string;
}

/** The anchor the push notification opens (`/ads-network/diffuseur#annonces-solidaires`). */
export const FREE_ADS_ANCHOR = 'annonces-solidaires';

const endsLabel = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : `Jusqu'au ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
};

/**
 * Free « annonces solidaires » (avis de recherche, collectes…) for this diffuseur
 * to post. Rufus: « ils prennent juste, ils postent comme ça » — nothing to
 * accept and nothing to verify. Their link carries the diffuseur's referral code,
 * so whoever joins SBC from it becomes their filleul.
 */
export default function FreeAdsToShare() {
  const [sharing, setSharing] = useState<FreeAdToShare | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  const { data: ads } = useQuery({
    queryKey: ['ads-free-to-share'],
    queryFn: async () => {
      const res = await sbcApiService.getFreeAdsToShare();
      return (res.isSuccessByStatusCode ? res.body?.data ?? [] : []) as FreeAdToShare[];
    },
  });

  // Opened from the push: bring the list into view once it has loaded.
  useEffect(() => {
    if (ads?.length && window.location.hash === `#${FREE_ADS_ANCHOR}`) {
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [ads?.length]);

  if (!ads?.length) return null;

  return (
    <section id={FREE_ADS_ANCHOR} ref={sectionRef} className="mt-6 scroll-mt-4">
      <h2 className="font-semibold text-gray-900 mb-1">Annonces solidaires à partager</h2>
      <p className="text-xs text-gray-500 mb-3">
        Avis de recherche, collectes pour des malades… Partagez-les en statut WhatsApp si vous le souhaitez :
        pas de vérification, et ce n'est pas rémunéré. Si quelqu'un rejoint SBC depuis votre lien, il devient
        votre filleul.
      </p>
      <div className="space-y-3">
        {ads.map((ad, i) => (
          <motion.div key={ad._id} {...adsItemMotion(i)} className="border border-border rounded-2xl p-4">
            <div className="flex gap-3">
              <img
                src={sbcApiService.generateThumbnailUrl(ad.mediaFileId, 160)}
                alt={ad.title}
                className="w-16 h-16 rounded-xl object-cover bg-gray-100 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <span className="inline-block mb-1 px-2 py-0.5 rounded-full bg-blue-50 text-primary text-[11px] font-semibold">
                  {ad.categoryLabel}
                </span>
                <p className="font-medium text-gray-900">{ad.title}</p>
                {ad.description && <p className="text-sm text-gray-600 line-clamp-2">{ad.description}</p>}
                {ad.endsAt && <p className="text-xs text-gray-500 mt-1">{endsLabel(ad.endsAt)}</p>}
              </div>
            </div>
            <button
              onClick={() => setSharing(ad)}
              className="w-full bg-green-600 text-white rounded-xl py-2.5 text-sm font-medium mt-3 flex items-center justify-center gap-2"
            >
              <HugeiconsIcon icon={Share08Icon} /> Partager
            </button>
          </motion.div>
        ))}
      </div>

      <AnimatePresence>
        {sharing && <FreeAdShareSheet ad={sharing} onClose={() => setSharing(null)} />}
      </AnimatePresence>
    </section>
  );
}

/** The visual, the text with its link, and the ways to get both into WhatsApp. */
export function FreeAdShareSheet({ ad, onClose }: { ad: FreeAdToShare; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  // Shown from the CDN, read through our own origin: the bucket sends no CORS headers.
  const shownUrl = sbcApiService.generateSettingsFileUrl(ad.mediaFileId);
  const bytesUrl = sbcApiService.generateStreamedFileUrl(ad.mediaFileId);
  const downloadUrl = sbcApiService.generateStreamedFileUrl(ad.mediaFileId, { download: true });
  const isVideo = ad.mediaType === 'video';

  const copy = async () => {
    await navigator.clipboard.writeText(ad.shareCaption);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const share = async () => {
    setNote(null);
    setBusy(true);
    try {
      const blob = await fetch(bytesUrl).then((r) => r.blob());
      const file = new File([blob], `annonce-solidaire.${blob.type.split('/')[1] || (isVideo ? 'mp4' : 'jpg')}`, { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: ad.shareCaption });
      } else if (navigator.share) {
        await navigator.share({ text: ad.shareCaption });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(a.href);
        await navigator.clipboard.writeText(ad.shareCaption);
        setNote(`${isVideo ? 'Vidéo téléchargée' : 'Image téléchargée'} et texte copié. Publiez-les depuis WhatsApp.`);
      }
    } catch (err) {
      // Closing the share sheet lands here too; not worth a message.
      if ((err as Error)?.name !== 'AbortError') {
        setNote(`Le partage n'a pas pu s'ouvrir. Téléchargez ${isVideo ? 'la vidéo' : "l'image"} et copiez le texte.`);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div
      className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    >
      <motion.div
        role="dialog"
        aria-label="Partager l'annonce solidaire"
        className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 max-h-[92vh] overflow-auto"
        initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-lg text-gray-900">Partager en statut</h2>
          <button onClick={onClose} aria-label="Fermer" className="text-gray-400"><HugeiconsIcon icon={Cancel01Icon} /></button>
        </div>

        {isVideo ? (
          <video src={shownUrl} controls playsInline className="w-full rounded-xl bg-gray-100 mb-3" />
        ) : (
          <img src={shownUrl} alt={ad.title} className="w-full rounded-xl bg-gray-100 mb-3" />
        )}

        <label className="text-xs text-gray-500">Texte à publier</label>
        <div className="border border-border rounded-xl p-3 text-sm text-gray-800 whitespace-pre-wrap break-words mt-1">
          {ad.shareCaption}
        </div>
        <button onClick={copy} className="text-sm text-primary mt-2">
          {copied ? 'Texte copié' : 'Copier le texte'}
        </button>
        <p className="text-xs text-gray-500 mt-1">
          Le lien est le vôtre : quelqu'un qui rejoint SBC en l'ouvrant devient votre filleul.
        </p>

        {note && <p className="text-sm text-amber-700 mt-3">{note}</p>}

        <button
          onClick={share}
          disabled={busy}
          className="w-full bg-green-600 text-white rounded-xl py-3 font-medium mt-4 flex items-center justify-center gap-2 disabled:bg-gray-400"
        >
          {busy ? <HugeiconsIcon icon={Loading03Icon} className="animate-spin" /> : <HugeiconsIcon icon={Share08Icon} />}
          Partager sur WhatsApp
        </button>
        <a
          href={downloadUrl}
          download
          className="w-full border border-border text-gray-700 rounded-xl py-3 font-medium mt-2 flex items-center justify-center gap-2"
        >
          <HugeiconsIcon icon={Download01Icon} /> {isVideo ? 'Télécharger la vidéo' : "Télécharger l'image"}
        </a>
      </motion.div>
    </motion.div>
  );
}
