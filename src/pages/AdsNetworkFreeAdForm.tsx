import { HugeiconsIcon } from '@hugeicons/react';
import { CharityIcon, Image01Icon, Loading03Icon, Shield01Icon } from '@hugeicons/core-free-icons';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import BackButton from '../components/common/BackButton';
import { sbcApiService } from '../services/SBCApiService';
import { useIsMember } from '../hooks/useIsMember';
import { ANNONCEUR_HOME } from '../utils/annonceur';
import { removeAccents } from '../utils/apiHelpers';
import { ADS_COUNTRIES, mergeCities } from '../utils/adsCountries';
import { pageFade, headerDrop, listContainer, listItem } from '../utils/motion';
import sbcLogo from '../assets/img/logo-sbc.png';

type Category = 'avis_de_recherche' | 'collecte_sante' | 'autre_solidaire';

const CATEGORIES: Array<{ value: Category; label: string; titleHint: string; descriptionHint: string }> = [
  {
    value: 'avis_de_recherche',
    label: 'Avis de recherche',
    titleHint: 'ex. Avis de recherche — Paul, 12 ans',
    descriptionHint: 'Nom, âge, description, lieu et date de la disparition…',
  },
  {
    value: 'collecte_sante',
    label: 'Collecte pour un malade',
    titleHint: 'ex. Aidons Marie à payer son opération',
    descriptionHint: "Qui est malade, de quoi il a besoin, comment l'aider…",
  },
  {
    value: 'autre_solidaire',
    label: 'Autre cause solidaire',
    titleHint: 'ex. Collecte de vêtements pour l\'orphelinat',
    descriptionHint: 'La cause, et comment aider.',
  },
];

/**
 * Free « annonce solidaire » (Rufus, 2026-12-19): an avis de recherche or a
 * collecte for a sick person. Once validated it is sent to every SBC diffuseur
 * (narrowed by the targeting below, if any), who share it on their status.
 *
 * Nothing to pay. Our team reviews it like any campaign, and the server adds the
 * SBC band below the picture or the video before anyone posts it — the preview
 * here shows that band so the member knows what will go out.
 */
function AdsNetworkFreeAdForm() {
  const navigate = useNavigate();
  const isMember = useIsMember();
  const goBack = isMember ? undefined : () => navigate(ANNONCEUR_HOME);
  const { id: editingId } = useParams<{ id: string }>();
  const isEditing = Boolean(editingId);

  const [category, setCategory] = useState<Category | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [caption, setCaption] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactWhatsapp, setContactWhatsapp] = useState('');
  const [countries, setCountries] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [cityInput, setCityInput] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ url: string; video: boolean } | null>(null);
  const [existingStatus, setExistingStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editingId) return;
    let cancelled = false;
    (async () => {
      const res = await sbcApiService.getAdsCampaign(editingId);
      const c = res.body?.data;
      if (cancelled || !c) return;
      setExistingStatus(c.status);
      setCategory(c.freeAdCategory ?? null);
      setTitle(c.title ?? '');
      setDescription(c.description ?? '');
      setCaption(c.suggestedCaption ?? '');
      setContactPhone(c.contactPhone ?? '');
      setContactWhatsapp(c.contactWhatsapp ?? '');
      setCountries(c.targeting?.countries ?? []);
      setCities(c.targeting?.cities ?? []);
      if (c.mediaFileId) {
        setPreview({ url: sbcApiService.generateSettingsFileUrl(c.mediaFileId), video: c.mediaType === 'video' });
      }
    })();
    return () => { cancelled = true; };
  }, [editingId]);

  const hints = CATEGORIES.find(c => c.value === category) ?? CATEGORIES[0];

  const pickFile = (f: File | null) => {
    setFile(f);
    setPreview(f ? { url: URL.createObjectURL(f), video: f.type.startsWith('video/') } : null);
  };

  const addCity = () => {
    setCities(mergeCities(cities, cityInput));
    setCityInput('');
  };
  const pendingCity = cityInput.trim();
  const allCities = mergeCities(cities, cityInput);

  const handleSubmit = async () => {
    setError(null);
    if (!category) return setError("Choisissez le type d'annonce.");
    if (!title.trim()) return setError('Donnez un titre à votre annonce.');
    if (!file && !isEditing) return setError("Ajoutez l'image ou la vidéo à diffuser.");
    if (file && !file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      return setError('Choisissez une image ou une vidéo.');
    }
    if (contactPhone.replace(/\D/g, '').length < 8) {
      return setError('Indiquez le numéro à appeler.');
    }

    setSubmitting(true);
    try {
      let mediaFileId: string | undefined;
      if (file) {
        const upload = await sbcApiService.uploadFile(file);
        mediaFileId = upload.body?.data?.fileId;
        if (!upload.isSuccessByStatusCode || !mediaFileId) {
          setError("Le visuel n'a pas pu être envoyé. Réessayez.");
          return;
        }
      }

      const body = {
        category,
        title: title.trim(),
        description: description.trim() || undefined,
        suggestedCaption: caption.trim() || undefined,
        contactPhone: contactPhone.trim(),
        contactWhatsapp: contactWhatsapp.trim() || undefined,
        targeting: {
          countries: countries.length ? countries : undefined,
          cities: allCities.length ? allCities.map(c => removeAccents(c)) : undefined,
        },
      };

      if (isEditing) {
        const saved = await sbcApiService.updateAdsCampaign(editingId!, mediaFileId ? { ...body, mediaFileId } : body);
        if (!saved.isSuccessByStatusCode) {
          setError(saved.body?.message || "Les modifications n'ont pas pu être enregistrées.");
          return;
        }
        if (existingStatus === 'rejected') {
          const resubmit = await sbcApiService.submitAdsCampaign(editingId!);
          if (!resubmit.isSuccessByStatusCode) {
            setError(resubmit.body?.message || 'Modifications enregistrées, mais le renvoi en validation a échoué.');
            return;
          }
        }
      } else {
        const created = await sbcApiService.createFreeAd({ ...body, mediaFileId: mediaFileId! });
        if (!created.isSuccessByStatusCode) {
          setError(created.body?.message || "L'annonce n'a pas pu être créée.");
          return;
        }
      }
      navigate('/ads-network/annonceur');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleCountry = (code: string) =>
    setCountries(countries.includes(code) ? countries.filter(c => c !== code) : [...countries, code]);

  return (
    <motion.div variants={pageFade} initial="hidden" animate="show" className="min-h-screen bg-white p-4 pb-24">
      <BackButton onClick={goBack} />

      <div className="max-w-2xl mx-auto">
        <motion.div variants={headerDrop}>
          <h1 className="text-2xl font-bold text-gray-900 mt-2 flex items-center gap-2">
            <HugeiconsIcon icon={CharityIcon} className="text-primary" />
            {isEditing ? "Modifier l'annonce solidaire" : 'Annonce solidaire gratuite'}
          </h1>
        </motion.div>

        <div className="bg-blue-50 border border-border rounded-xl p-3 mt-3 text-sm text-blue-900 flex items-start gap-2">
          <HugeiconsIcon icon={Shield01Icon} className="mt-0.5 shrink-0" />
          <span>
            Gratuit, pour un avis de recherche ou une collecte pour un malade. Notre équipe relit chaque
            annonce, puis elle est envoyée à tous les diffuseurs SBC, qui la partagent sur leur statut WhatsApp.
            Un petit bandeau SBC est ajouté sous votre image ou votre vidéo.
          </span>
        </div>

        <motion.div variants={listContainer} initial="hidden" animate="show" className="space-y-4 mt-5">
          <motion.div variants={listItem}>
            <label className="block text-sm font-medium text-gray-800 mb-2">Type d'annonce</label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map(c => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategory(c.value)}
                  className={`px-3 py-2 rounded-full text-sm border ${category === c.value ? 'bg-primary text-white border-primary' : 'bg-white text-gray-700 border-border'}`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </motion.div>

          <motion.div variants={listItem}>
            <label className="block text-sm font-medium text-gray-800 mb-1">Image ou vidéo</label>
            <label className="block border-2 border-dashed border-border rounded-2xl p-3 cursor-pointer">
              {preview ? (
                // What will go out: the member's visual with the SBC band below it.
                <div className="mx-auto max-w-[280px] rounded-xl overflow-hidden ring-1 ring-gray-200">
                  {preview.video ? (
                    <video src={preview.url} className="w-full max-h-72 object-contain bg-black" muted playsInline controls />
                  ) : (
                    <img src={preview.url} alt="Aperçu" className="w-full max-h-72 object-contain bg-gray-50" />
                  )}
                  {/* Same proportions as the server's band: one line, about 2.6 % of the width. */}
                  <div className="flex items-center justify-center gap-1 bg-[#115CF6] px-1 py-[3px]">
                    <span className="bg-white rounded-[3px] p-px shrink-0">
                      <img src={sbcLogo} alt="" className="w-2.5 h-2.5 object-contain" />
                    </span>
                    <span className="text-white font-semibold text-[7.5px] leading-none whitespace-nowrap">
                      Avec SBC, gagne de l'argent avec tes vues WhatsApp
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-6">
                  <HugeiconsIcon icon={Image01Icon} className="text-gray-400" size={28} />
                  <span className="text-sm text-gray-500 mt-2">Choisir une image ou une vidéo</span>
                </div>
              )}
              <input
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <p className="text-xs text-gray-500 mt-1">
              Le bandeau est ajouté sous votre visuel : il ne cache rien, pas même un numéro écrit en bas.
            </p>
          </motion.div>

          <motion.div variants={listItem}>
            <label className="block text-sm font-medium text-gray-800 mb-1">Titre</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder={hints.titleHint}
              className="w-full border border-border rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </motion.div>

          <motion.div variants={listItem}>
            <label className="block text-sm font-medium text-gray-800 mb-1">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              maxLength={2000}
              placeholder={hints.descriptionHint}
              className="w-full border border-border rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </motion.div>

          <motion.div variants={listItem}>
            <label className="block text-sm font-medium text-gray-800 mb-1">Texte proposé aux diffuseurs</label>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={3}
              maxLength={600}
              placeholder="Le texte qui accompagnera votre visuel sur leur statut."
              className="w-full border border-border rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </motion.div>

          <motion.div variants={listItem}>
            <label className="block text-sm font-medium text-gray-800 mb-1">Qui contacter</label>
            <input
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              inputMode="tel"
              placeholder="Numéro à appeler (obligatoire)"
              className="w-full border border-border rounded-xl px-4 py-3 mb-2 focus:ring-2 focus:ring-primary focus:outline-none"
            />
            <input
              value={contactWhatsapp}
              onChange={(e) => setContactWhatsapp(e.target.value)}
              inputMode="tel"
              placeholder="WhatsApp (facultatif, ex. +237600000000)"
              className="w-full border border-border rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </motion.div>

          <motion.div variants={listItem}>
            <label className="block text-sm font-medium text-gray-800 mb-1">Où la diffuser ?</label>
            <p className="text-xs text-gray-500 mb-2">Facultatif. Sans choix, elle est proposée partout.</p>
            <div className="flex flex-wrap gap-2 mb-3">
              {ADS_COUNTRIES.map(c => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => toggleCountry(c.code)}
                  className={`px-3 py-1.5 rounded-full text-sm border ${countries.includes(c.code) ? 'bg-primary text-white border-primary' : 'bg-white text-gray-700 border-border'}`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCity(); } }}
                enterKeyHint="done"
                placeholder="Ville, ex. Douala"
                className="flex-1 min-w-0 border border-border rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={addCity}
                disabled={!pendingCity}
                className="shrink-0 px-4 rounded-xl border border-primary text-primary font-semibold disabled:opacity-40"
              >
                Ajouter
              </button>
            </div>
            {cities.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {cities.map(c => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCities(cities.filter(x => x !== c))}
                    className="px-3 py-1.5 rounded-full text-sm border bg-primary text-white border-primary"
                  >
                    {c} ×
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        </motion.div>

        {error && (
          <div className="bg-red-50 border border-border rounded-xl p-3 text-sm text-red-800 mt-4">{error}</div>
        )}

        <button
          onClick={handleSubmit}
          disabled={submitting}
          className="w-full bg-primary text-white rounded-xl py-3 font-medium mt-5 disabled:bg-gray-400 flex items-center justify-center gap-2"
        >
          {submitting && <HugeiconsIcon icon={Loading03Icon} className="animate-spin" />}
          {isEditing
            ? (existingStatus === 'rejected' ? 'Enregistrer et renvoyer en validation' : 'Enregistrer les modifications')
            : 'Envoyer à la validation'}
        </button>
      </div>
    </motion.div>
  );
}

export default AdsNetworkFreeAdForm;
