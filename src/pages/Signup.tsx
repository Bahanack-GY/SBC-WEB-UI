import { HugeiconsIcon } from '@hugeicons/react';
import { Call02Icon, EyeIcon, User02Icon, ViewOffIcon } from '@hugeicons/core-free-icons';
import { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useAffiliation } from '../contexts/AffiliationContext';
import { sbcApiService } from '../services/SBCApiService';
import { handleApiResponse } from '../utils/apiHelpers';
import { ApiResponse } from '../services/ApiResponse';
import { clearSignupCache } from '../utils/signupHelpers';
import { safeRecoveryApiCall, debounce } from '../utils/recoveryHelpers';
import RecoveryCompletedNotification from '../components/RecoveryCompletedNotification';
import { allCountries, worldCountryCodes, DEFAULT_DIAL_CODE, splitStoredPhone } from '../utils/countriesData';
import { isBenin } from '../utils/privacy';
import PublicFooter from '../components/common/PublicFooter';
import TermsLink from '../components/common/TermsLink';
import { pageFade, sectionRise, headerDrop } from '../utils/motion';
import { isAnnonceurSignup } from '../utils/annonceur';

interface SignupData {
  nom: string;
  email: string;
  password?: string;
  confirmPassword?: string;
  whatsapp: string;
  pays: string;
  parrain: string;
  /** Terms of use and privacy policy accepted. */
  cgu: boolean;
  /** Hosting and processing of the data outside Benin accepted (APDP). */
  dataTransfer: boolean;
}

interface SignupErrors {
  nom?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  whatsapp?: string;
  pays?: string;
  cgu?: string;
  general?: string;
  emailExists?: string;
  whatsappExists?: string;
  parrain?: string;
}

const initialData: SignupData = {
  nom: '',
  email: '',
  password: '',
  confirmPassword: '',
  whatsapp: '',
  pays: '',
  parrain: '',
  cgu: false,
  dataTransfer: false,
};

/**
 * What the form keeps in localStorage between visits: never the passwords,
 * and never the agreements (they are ticked again, knowingly).
 */
const draftOf = (data: SignupData, whatsapp: string) => {
  const { password: _pw, confirmPassword: _confirm, cgu: _cgu, dataTransfer: _transfer, ...rest } = data;
  void _pw; void _confirm; void _cgu; void _transfer;
  return { ...rest, whatsapp };
};



const DEBOUNCE_DELAY = 3000;
const STORAGE_KEY_DATA = 'signupFormData';
const TOTAL_STEPS = 2;

function Signup() {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<SignupData>(initialData);
  // The hosting consent is asked of Benin members only (Rufus, 2026-11-08).
  const beninSelected = isBenin(allCountries.find(c => c.value === data.pays)?.code ?? data.pays);
  // Nothing typed reaches the server before the agreements (APDP's letter of 2026-12-17);
  // a Benin number waits for the hosting agreement too.
  const consentGiven = data.cgu;
  const phoneMayLeave = data.cgu && (!beninSelected || data.dataTransfer);
  const [errors, setErrors] = useState<SignupErrors>({});
  const [selectedCode, setSelectedCode] = useState(DEFAULT_DIAL_CODE);
  const [loading, setLoading] = useState(false);
  const [checkingExistence, setCheckingExistence] = useState(false);
  const [affiliateName, setAffiliateName] = useState<string | null>(null);
  const [affiliateLoading, setAffiliateLoading] = useState(false);
  const [isAffiliationCodeDisabled, setIsAffiliationCodeDisabled] = useState(false);
  
  // Recovery-related state
  const [pendingRecovery, setPendingRecovery] = useState<any>(null);
  const [showRecoveryPreview, setShowRecoveryPreview] = useState(false);
  const [showRecoveryCompletedNotification, setShowRecoveryCompletedNotification] = useState(false);
  const [recoveryCompletedData, setRecoveryCompletedData] = useState<any>(null);
  const [recoveryStatus, setRecoveryStatus] = useState<{
    email?: 'checking' | 'recoverable' | 'none';
    phone?: 'checking' | 'recoverable' | 'none';
  }>({});
  const [conflictStatus, setConflictStatus] = useState<{
    email?: string;
    phone?: string;
    conflictType?: string;
    message?: string;
  }>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const { register } = useAuth();
  const { affiliationCode } = useAffiliation();
  // /signup/formulaire?annonceur=1: an advertiser account, no pack and no parrain
  // needed (Rufus, 2026-11-13). Read once: registering clears the query string.
  const [annonceur] = useState(() => isAnnonceurSignup(location.search));

  useEffect(() => {
    try {
      // Pre-fill from URL parameters (from recovery redirect)
      const urlParams = new URLSearchParams(window.location.search);
      const emailFromUrl = urlParams.get('email');
      const phoneFromUrl = urlParams.get('phone');
      const countryFromUrl = urlParams.get('country');
      
      const savedData = localStorage.getItem(STORAGE_KEY_DATA);
      
      let dataToSet = { ...initialData };

      if (savedData) {
        const parsedData: SignupData = JSON.parse(savedData);
        // Older builds saved the passwords here: drop them, and rewrite the draft without them.
        const clean = draftOf({ ...initialData, ...parsedData }, parsedData.whatsapp ?? '');
        if ('password' in parsedData || 'confirmPassword' in parsedData) {
          localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(clean));
        }
        dataToSet = { ...dataToSet, ...clean };
      }
      
      // URL parameters override saved data
      const passwordFromUrl = urlParams.get('password');
      if (emailFromUrl || phoneFromUrl || countryFromUrl || passwordFromUrl) {
        dataToSet = {
          ...dataToSet,
          email: emailFromUrl || dataToSet.email,
          pays: countryFromUrl || dataToSet.pays,
          password: passwordFromUrl || dataToSet.password,
          confirmPassword: passwordFromUrl || dataToSet.confirmPassword
        };
        
        if (phoneFromUrl) {
          // Split the dial code off (longest code first; the country from the
          // link settles codes shared by several countries).
          const { dial, local } = splitStoredPhone(phoneFromUrl, countryFromUrl);
          setSelectedCode(dial);
          dataToSet.whatsapp = local;
        }
      }

      setData(dataToSet);
      
      // Handle phone number parsing for saved data (if not from URL)
      if (dataToSet.whatsapp && !phoneFromUrl) {
        
        // The draft keeps the national part; read it against the chosen country
        // so "675…" stays Cameroonian instead of becoming a +675 number.
        const { dial, local } = splitStoredPhone(dataToSet.whatsapp, dataToSet.pays);
        setSelectedCode(dial);
        setData(prev => ({ ...prev, whatsapp: local }));
      } else if (!phoneFromUrl) {
        // Set default country code if no phone number
        setSelectedCode(DEFAULT_DIAL_CODE);
      }

    } catch (error) {
    }
  }, []);

  useEffect(() => {
    if (affiliationCode) {
      setData(prev => ({ ...prev, parrain: affiliationCode }));
      setIsAffiliationCodeDisabled(true);
      const fetchAffiliateInfo = async () => {
        setAffiliateLoading(true);
        try {
          const response = await sbcApiService.getAffiliationInfo(affiliationCode);
          const result = handleApiResponse(response);
          if (result && result.name) {
            setAffiliateName(result.name);
            setErrors(prev => ({ ...prev, parrain: undefined }));
          } else {
            setAffiliateName(null);
          }
        } catch (error) {
          setAffiliateName(null);
        } finally {
          setAffiliateLoading(false);
        }
      };
      fetchAffiliateInfo();
    } else if (!localStorage.getItem(STORAGE_KEY_DATA)) {
      setIsAffiliationCodeDisabled(false);
      setData(prev => ({ ...prev, parrain: '' }));
      setAffiliateName(null);
    }
  }, [affiliationCode, localStorage.getItem(STORAGE_KEY_DATA)]);

  useEffect(() => {
    const handler = setTimeout(() => {
      if (!isAffiliationCodeDisabled && data.parrain) {
        setAffiliateLoading(true);
        setErrors(prev => ({ ...prev, parrain: undefined }));
        sbcApiService.getAffiliationInfo(data.parrain)
          .then(response => {
            const result = handleApiResponse(response);
            if (result && result.name) {
              setAffiliateName(result.name);
              setErrors(prev => ({ ...prev, parrain: undefined }));
            } else {
              setAffiliateName(null);
              if (data.parrain) {
                setErrors(prev => ({ ...prev, parrain: 'Code parrain invalide.' }));
              }
            }
          })
          .catch(error => {
            setAffiliateName(null);
            let errorMessage = 'Erreur lors de la vérification du code parrain.';
            if (error instanceof Error) { errorMessage = error.message; }
            else if (error instanceof ApiResponse && error.body?.message) { errorMessage = error.body.message; }
            if (data.parrain) {
              setErrors(prev => ({ ...prev, parrain: errorMessage }));
            }
          })
          .finally(() => {
            setAffiliateLoading(false);
          });
      } else if (!data.parrain && !isAffiliationCodeDisabled) {
        setAffiliateName(null);
        setErrors(prev => ({ ...prev, parrain: undefined }));
        setAffiliateLoading(false);
      }
    }, DEBOUNCE_DELAY);

    return () => {
      clearTimeout(handler);
    };
  }, [data.parrain, isAffiliationCodeDisabled]);

  // Check for pending recoveries when email/phone changes
  const checkPendingRecoveries = useCallback(
    debounce(async (email: string, phoneNumber?: string) => {
      if (email || phoneNumber) {
        // Set checking status
        setRecoveryStatus(prev => ({
          ...prev,
          email: email ? 'checking' : prev.email,
          phone: phoneNumber ? 'checking' : prev.phone
        }));

        try {
          const fullPhoneNumber = phoneNumber ? `${selectedCode.code}${phoneNumber}` : undefined;

          const recoveryResponse = await safeRecoveryApiCall(
            () => sbcApiService.checkRecoveryRegistration(email, fullPhoneNumber)
          );


          if (recoveryResponse) {

            // First check if it's a 409 Conflict error
            const conflictError = sbcApiService.parseConflictError(recoveryResponse);

            if (conflictError) {

              // Handle conflict error - set conflict status for display below fields
              const newConflictStatus = {
                conflictType: conflictError.conflictType,
                message: conflictError.message,
                email: conflictError.conflictType === 'EMAIL_TAKEN' || conflictError.conflictType === 'BOTH_TAKEN' ? 'conflict' : undefined,
                phone: conflictError.conflictType === 'PHONE_TAKEN' || conflictError.conflictType === 'BOTH_TAKEN' ? 'conflict' : undefined
              };

              setConflictStatus(newConflictStatus);

              // Set none status for recovery
              setRecoveryStatus(prev => ({
                ...prev,
                email: email ? 'none' : prev.email,
                phone: phoneNumber ? 'none' : prev.phone
              }));
              setPendingRecovery(null);
              return;
            }

            // If no conflict error, proceed with normal recovery check
            const recoveryData = handleApiResponse(recoveryResponse);

            if (recoveryData && recoveryData.hasPendingRecoveries) {
              setPendingRecovery(recoveryData);
              // Clear any previous conflict status
              setConflictStatus({});
              // Set recoverable status
              setRecoveryStatus(prev => ({
                ...prev,
                email: email ? 'recoverable' : prev.email,
                phone: phoneNumber ? 'recoverable' : prev.phone
              }));
            } else {
              setPendingRecovery(null);
              // Clear any previous conflict status
              setConflictStatus({});
              // Set none status
              setRecoveryStatus(prev => ({
                ...prev,
                email: email ? 'none' : prev.email,
                phone: phoneNumber ? 'none' : prev.phone
              }));
            }
          } else {
            setPendingRecovery(null);
            // Clear any previous conflict status
            setConflictStatus({});
            // Set none status
            setRecoveryStatus(prev => ({
              ...prev,
              email: email ? 'none' : prev.email,
              phone: phoneNumber ? 'none' : prev.phone
            }));
          }
        } catch (error) {
          // Set none status on error
          setPendingRecovery(null);
          // Clear any previous conflict status
          setConflictStatus({});
          setRecoveryStatus(prev => ({
            ...prev,
            email: email ? 'none' : prev.email,
            phone: phoneNumber ? 'none' : prev.phone
          }));
        }
      } else {
        // Reset status when fields are empty
        setRecoveryStatus({});
        setPendingRecovery(null);
        // Clear any conflict status
        setConflictStatus({});
      }
    }, 800), // Increased delay to avoid too many API calls
    [selectedCode.code]
  );

  useEffect(() => {
    if (!consentGiven) return;
    const phone = phoneMayLeave ? data.whatsapp : '';
    if (data.email || phone) {
      checkPendingRecoveries(data.email, phone);
    } else {
      setPendingRecovery(null);
      setShowRecoveryPreview(false);
    }
  }, [data.email, data.whatsapp, consentGiven, phoneMayLeave, checkPendingRecoveries]);

  // Check recovery completion after registration
  const checkRecoveryCompletion = async (email: string, phoneNumber?: string) => {
    try {
      const fullPhoneNumber = phoneNumber ? `${selectedCode.code}${phoneNumber}` : undefined;
      const recoveryResponse = await safeRecoveryApiCall(
        () => sbcApiService.getRecoveryNotification(email, fullPhoneNumber)
      );

      if (recoveryResponse) {
        const recoveryData = handleApiResponse(recoveryResponse);
        if (recoveryData && recoveryData.hasRecoveries) {
          setRecoveryCompletedData(recoveryData);
          setShowRecoveryCompletedNotification(true);
        }
      }
    } catch (error) {
      // Silently fail - don't show notification if there's an error
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const checked = type === 'checkbox' ? (e.target as HTMLInputElement).checked : undefined;
    if (name === 'countryCodeSelect') {
      const code = worldCountryCodes.find(c => c.value === value) || DEFAULT_DIAL_CODE;
      setSelectedCode(code);
      const whatsappNumber = data.whatsapp;
      setData(prev => ({ ...prev, whatsapp: whatsappNumber }));
      return;
    }
    setData((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));

    if (name === 'email' || name === 'whatsapp' || name === 'parrain') {
      setErrors(prev => {
        const updated = { ...prev, general: undefined, emailExists: undefined, whatsappExists: undefined };
        if (name === 'parrain') {
          updated.parrain = undefined;
          setAffiliateName(null);
          setAffiliateLoading(false);
        }
        return updated;
      });
    }

    if (errors[name as keyof SignupErrors] && name !== 'parrain') {
      setErrors(prev => ({ ...prev, [name]: undefined }));
    }
  };

  // Inline debounced email existence check
  useEffect(() => {
    if (!consentGiven || !data.email || !/\S+@\S+\.\S+$/.test(data.email)) return;
    const handler = setTimeout(async () => {
      try {
        const response = await sbcApiService.checkUserExistence({ email: data.email });
        const result = handleApiResponse(response);
        if (result?.exists) {
          setErrors(prev => ({ ...prev, emailExists: 'Cet email est déjà utilisé.' }));
        }
      } catch {
        // Silently fail — will be caught again on submit
      }
    }, 1000);
    return () => clearTimeout(handler);
  }, [data.email, consentGiven]);

  // Inline debounced WhatsApp existence check
  useEffect(() => {
    if (!phoneMayLeave || !data.whatsapp) return;
    const handler = setTimeout(async () => {
      try {
        const phoneNumber = `${selectedCode.code}${data.whatsapp}`;
        const response = await sbcApiService.checkUserExistence({ phoneNumber });
        const result = handleApiResponse(response);
        if (result?.exists) {
          setErrors(prev => ({ ...prev, whatsappExists: 'Ce numéro WhatsApp est déjà utilisé.' }));
        }
      } catch {
        // Silently fail
      }
    }, 1000);
    return () => clearTimeout(handler);
  }, [data.whatsapp, selectedCode.code, phoneMayLeave]);

  // Helper function to render recovery status message
  const renderRecoveryStatusMessage = (type: 'email' | 'phone') => {
    const status = recoveryStatus[type];

    if (!status) return null;

    switch (status) {
      case 'checking':
        return (
          <div className="text-blue-500 text-xs mt-1 flex items-center">
            <span className="animate-spin mr-1">⟲</span>
            Vérification de récupération...
          </div>
        );
      case 'recoverable':
        // Simple, concise message with transaction info
        const transactionCount = pendingRecovery?.recoveryDetails?.totalTransactions || 0;
        const totalAmount = pendingRecovery?.recoveryDetails?.totalAmount || 0;

        return (
          <div className="text-green-600 text-xs mt-1 flex items-center">
            <span className="mr-1">✓</span>
            Compte récupérable détecté ({transactionCount} transaction{transactionCount > 1 ? 's' : ''}, {totalAmount} XAF)
          </div>
        );
      case 'none':
        return null; // Don't show anything for no recovery
      default:
        return null;
    }
  };

  // Helper function to render conflict status message
  const renderConflictStatusMessage = (type: 'email' | 'phone') => {
    const hasConflict = conflictStatus[type] === 'conflict';

    if (!hasConflict) return null;

    return (
      <div className="text-red-500 text-xs mt-1 flex items-center">
        <span className="mr-1">⚠️</span>
        {conflictStatus.message}
      </div>
    );
  };

  const validateStep = async (): Promise<boolean> => {
    let valid = true;
    const newErrors: SignupErrors = {};
    setErrors(prev => ({ ...prev, general: undefined, emailExists: undefined, whatsappExists: undefined, parrain: undefined }));

    if (step === 0) {
      if (!data.cgu) { newErrors.cgu = 'Acceptez les conditions pour commencer.'; valid = false; }
      if (!data.nom) { newErrors.nom = 'Nom complet requis'; valid = false; }
      if (!/\S+@\S+\.\S+$/.test(data.email)) { newErrors.email = 'Email invalide'; valid = false; }
      if (!data.password || data.password.length < 8) { newErrors.password = 'Mot de passe doit avoir au moins 8 caractères.'; valid = false; }
      if (data.password !== data.confirmPassword) { newErrors.confirmPassword = 'Les mots de passe ne correspondent pas'; valid = false; }

      // Block if inline check already found email exists
      if (errors.emailExists) { newErrors.emailExists = errors.emailExists; valid = false; }

      // Also run a fresh check if no inline error yet
      if (valid && data.email && /\S+@\S+\.\S+$/.test(data.email)) {
        setCheckingExistence(true);
        try {
          const response = await sbcApiService.checkUserExistence({ email: data.email });
          const result = handleApiResponse(response);
          if (result?.exists) {
            newErrors.emailExists = 'Cet email est déjà utilisé.';
            valid = false;
          }
        } catch (error) {
          let errorMessage = 'Erreur lors de la vérification de l\'email.';
          if (error instanceof Error) { errorMessage = error.message; }
          else if (error instanceof ApiResponse && error.body?.message) { errorMessage = error.body.message; }
          newErrors.general = errorMessage;
          valid = false;
        } finally {
          setCheckingExistence(false);
        }
      }
    }

    if (step === 1) {
      if (!data.whatsapp) { newErrors.whatsapp = 'Numéro WhatsApp requis'; valid = false; }
      if (!data.pays) { newErrors.pays = 'Pays requis'; valid = false; }
      if (!data.cgu) { newErrors.cgu = 'Acceptez les conditions pour créer votre compte.'; valid = false; }
      if (beninSelected && !data.dataTransfer) { newErrors.cgu = 'Acceptez l’hébergement de vos données hors du Bénin pour créer votre compte.'; valid = false; }
      if (!data.parrain) {
        if (!annonceur) { newErrors.parrain = 'Code parrain requis.'; valid = false; }
      } else if (!isAffiliationCodeDisabled && !affiliateName) {
        newErrors.parrain = 'Code parrain invalide ou non vérifié.';
        valid = false;
      }

      // Check email/whatsapp existence on final step
      if (valid && data.email && data.whatsapp && /\S+@\S+\.\S+$/.test(data.email)) {
        setCheckingExistence(true);
        let emailExists = false;
        let whatsappExists = false;
        let checkGeneralError = false;

        try {
          const emailResponse = await sbcApiService.checkUserExistence({ email: data.email });
          const emailResult = handleApiResponse(emailResponse);
          if (emailResult?.exists) {
            newErrors.emailExists = 'Cet email est déjà utilisé.';
            emailExists = true;
          }
        } catch (error) {
          let errorMessage = 'Erreur lors de la vérification de l\'email.';
          if (error instanceof Error) { errorMessage = error.message; }
          else if (error instanceof ApiResponse && error.body?.message) { errorMessage = error.body.message; }
          newErrors.general = errorMessage;
          checkGeneralError = true;
        }

        try {
          const phoneNumber = `${selectedCode.code}${data.whatsapp}`;
          const whatsappResponse = await sbcApiService.checkUserExistence({ phoneNumber: phoneNumber });
          const whatsappResult = handleApiResponse(whatsappResponse);
          if (whatsappResult?.exists) {
            newErrors.whatsappExists = 'Ce numéro WhatsApp est déjà utilisé.';
            whatsappExists = true;
          }
        } catch (error) {
          let errorMessage = 'Erreur lors de la vérification du numéro WhatsApp.';
          if (error instanceof Error) { errorMessage = error.message; }
          else if (error instanceof ApiResponse && error.body?.message) { errorMessage = error.body.message; }
          if (!newErrors.general) {
            newErrors.general = errorMessage;
            checkGeneralError = true;
          }
        } finally {
          setCheckingExistence(false);
        }

        if (emailExists || whatsappExists || checkGeneralError) {
          valid = false;
        }
      }
    }

    setErrors(newErrors);
    return valid;
  };

  const handleNext = async (e: React.FormEvent) => {
    e.preventDefault();
    const isValid = await validateStep();
    if (isValid) {
      const dataToSave = draftOf(data, `${selectedCode.code}${data.whatsapp}`);
      try {
        localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(dataToSave));
      } catch (error) {
      }
      setStep((s) => s + 1);
    }
  };

  const handlePrev = (e: React.FormEvent) => {
    e.preventDefault();
    setStep((s) => s - 1);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const isValid = await validateStep();
    if (isValid) {
      setLoading(true);
      setErrors({});
      try {
        const countryCode = allCountries.find(c => c.value === data.pays)?.code || data.pays;
        const userData = {
          email: data.email,
          password: data.password,
          name: data.nom,
          phoneNumber: `${selectedCode.code}${data.whatsapp}`,
          referrerCode: data.parrain || undefined,
          country: countryCode,
          consents: { privacy: data.cgu, dataTransfer: beninSelected && data.dataTransfer },
          ...(annonceur ? { signupIntent: 'annonceur' } : {}),
        };

        const result = await register(userData);

        // Check for recovery completion after successful registration
        setTimeout(async () => {
          await checkRecoveryCompletion(data.email, data.whatsapp);
        }, 2000); // Wait 2 seconds for backend recovery processing

        // Clear all signup cache including URL parameters
        clearSignupCache();

        // Email verified after payment (2026-11-23): a member sign-up is signed in at once, no code.
        if (result.signedIn) {
          const sso = sessionStorage.getItem('sso_return_to');
          if (sso) { sessionStorage.removeItem('sso_return_to'); window.location.replace(sso); return; }
          navigate('/', { replace: true });
          return;
        }

        navigate('/otp', {
          state: {
            userId: result.userId,
            email: data.email,
            fromRegistration: true,
            annonceur,
          }
        });
      } catch (error) {
        setLoading(false);
        let errorMessage = 'Registration failed.';
        if (error instanceof Error) { errorMessage = error.message; }
        else if (error instanceof ApiResponse && error.body?.message) { errorMessage = error.body.message; }
        setErrors({ general: errorMessage });
      }
    }
  };

  const stepIcons = [
    <HugeiconsIcon icon={User02Icon} size={40} className="text-primary mx-auto" />,
    <HugeiconsIcon icon={Call02Icon} size={40} className="text-primary mx-auto" />,
  ];

  return (
    <motion.div variants={pageFade} initial="hidden" animate="show" className="min-h-screen flex flex-col items-center justify-center bg-bg py-8 px-4">
      <motion.div variants={sectionRise} className="w-full max-w-md bg-white rounded-3xl p-8 border border-border">
        {/* Progress indicator */}
        <div className="flex items-center justify-center gap-2 mb-6">
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <div
              key={i}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i <= step ? 'bg-primary w-10' : 'bg-gray-200 w-6'
              }`}
            />
          ))}
        </div>

        <motion.div variants={headerDrop}>
          <div className="mb-4">{stepIcons[step]}</div>
          <h2 className="text-2xl font-bold text-center text-gray-800 mb-2">{annonceur ? 'Créer un compte annonceur' : 'Créer un compte'}</h2>
          {annonceur && (
            <p className="text-center text-sm text-gray-600 mb-2">Pour lancer une campagne de publicité, sans acheter de pack SBC.</p>
          )}
          <p className="text-center text-gray-500 mb-6">
            {step === 0 ? 'Vos informations personnelles' : annonceur ? 'Contact' : 'Contact et parrainage'}
          </p>
        </motion.div>

        <form className="flex flex-col gap-4">
          {step === 0 && (
            <>
              <div className="rounded-xl border border-border bg-gray-50 p-3">
                <p className="text-sm text-gray-600 mb-2">Avant de commencer, lisez les conditions et la politique de confidentialité : elles disent quelles données SBC collecte et pourquoi.</p>
                <label className="flex items-start gap-2 text-sm text-gray-700">
                  <input type="checkbox" name="cgu" checked={data.cgu} onChange={handleChange} className="mt-1 shrink-0 accent-[#115CF6]" />
                  <span>
                    J'accepte les <TermsLink newTab className="text-primary underline">conditions d'utilisation</TermsLink> et
                    la <a href="/confidentialite" target="_blank" rel="noopener noreferrer" className="text-primary underline">politique de confidentialité</a>
                  </span>
                </label>
                {errors.cgu && <div className="text-red-500 text-xs mt-1">{errors.cgu}</div>}
              </div>
              <fieldset disabled={!data.cgu} className="flex flex-col gap-4 disabled:opacity-50">
              <div>
                <label className="block text-gray-700 mb-1">👤 Nom complet</label>
                <input name="nom" value={data.nom} onChange={handleChange} placeholder="Ex: Jean Paul" className={`w-full border ${errors.nom ? 'border-danger' : 'border-border'} rounded-xl px-4 py-2 focus:outline-none`} />
                {errors.nom && <div className="text-red-500 text-xs">{errors.nom}</div>}
              </div>
              <div>
                <label className="block text-gray-700 mb-1">📧 Email</label>
                <input name="email" value={data.email} onChange={handleChange} placeholder="Ex: Jeanpierre@gmail.com" className={`w-full border ${errors.email || errors.emailExists ? 'border-danger' : 'border-border'} rounded-xl px-4 py-2 focus:outline-none`} />
                {errors.email && <div className="text-red-500 text-xs">{errors.email}</div>}
                {errors.emailExists && <div className="text-red-500 text-xs">{errors.emailExists}</div>}
                {renderRecoveryStatusMessage('email')}
                {renderConflictStatusMessage('email')}
              </div>
              <div>
                <label className="block text-gray-700 mb-1">🔒 Mot de passe</label>
                <div className="relative">
                  <input data-openreplay-hidden=""
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={data.password}
                    onChange={handleChange}
                    placeholder="Mot de passe"
                    className={`w-full border ${errors.password ? 'border-danger' : 'border-border'} rounded-xl px-4 py-2 pr-12 focus:outline-none`}
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <HugeiconsIcon icon={ViewOffIcon} size={18} /> : <HugeiconsIcon icon={EyeIcon} size={18} />}
                  </button>
                </div>
                {errors.password && <div className="text-red-500 text-xs">{errors.password}</div>}
              </div>
              <div>
                <label className="block text-gray-700 mb-1">🔐 Confirmer le mot de passe</label>
                <div className="relative">
                  <input data-openreplay-hidden=""
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={data.confirmPassword}
                    onChange={handleChange}
                    placeholder="Confirmer mot de passe"
                    className={`w-full border ${errors.confirmPassword ? 'border-danger' : 'border-border'} rounded-xl px-4 py-2 pr-12 focus:outline-none`}
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  >
                    {showConfirmPassword ? <HugeiconsIcon icon={ViewOffIcon} size={18} /> : <HugeiconsIcon icon={EyeIcon} size={18} />}
                  </button>
                </div>
                {errors.confirmPassword && <div className="text-red-500 text-xs">{errors.confirmPassword}</div>}
              </div>
              </fieldset>
              {errors.general && <div className="text-red-500 text-xs text-center mt-2">{errors.general}</div>}
            </>
          )}
          {step === 1 && (
            <>
              <div>
                <label className="block text-gray-700 mb-1">🌍 Pays</label>
                <select name="pays" value={data.pays} onChange={handleChange} className={`w-full border ${errors.pays ? 'border-danger' : 'border-border'} rounded-xl px-4 py-2 focus:outline-none`}>
                  <option value="">Sélectionner le pays</option>
                  {allCountries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
                {errors.pays && <div className="text-red-500 text-xs">{errors.pays}</div>}
              </div>
              {beninSelected && (
                <label className="flex items-start gap-2 text-sm text-gray-700">
                  <input type="checkbox" name="dataTransfer" checked={data.dataTransfer} onChange={handleChange} className="mt-1 shrink-0 accent-[#115CF6]" />
                  <span>J'accepte que mes données soient hébergées et traitées hors du Bénin (serveurs en Allemagne)</span>
                </label>
              )}
              {errors.cgu && <div className="text-red-500 text-xs">{errors.cgu}</div>}
              <div>
                <label className="block text-gray-700 mb-1">📱 Numéro WhatsApp</label>
                <div className="flex gap-2">
                  <select
                    className="border rounded-xl px-2 py-2 focus:outline-none focus:ring-2 focus:ring-primary bg-white"
                    name="countryCodeSelect"
                    value={selectedCode.value}
                    onChange={handleChange}
                  >
                    {worldCountryCodes.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                  <input
                    name="whatsapp"
                    value={data.whatsapp}
                    onChange={handleChange}
                    placeholder="Ex: 675090755"
                    className={`flex-1 border ${errors.whatsapp || errors.whatsappExists ? 'border-danger' : 'border-border'} rounded-xl px-4 py-2 focus:outline-none`}
                    style={{ minWidth: 0 }}
                  />
                </div>
                {errors.whatsapp && <div className="text-red-500 text-xs">{errors.whatsapp}</div>}
                {errors.whatsappExists && <div className="text-red-500 text-xs">{errors.whatsappExists}</div>}
                {renderRecoveryStatusMessage('phone')}
                {renderConflictStatusMessage('phone')}
              </div>
              <div>
                <label className="block text-gray-700 mb-1">🔗 Code parrain{annonceur && ' (facultatif)'}</label>
                <input
                  name="parrain"
                  value={data.parrain}
                  onChange={handleChange}
                  placeholder={annonceur ? 'Si un membre SBC vous a recommandé' : 'Code du parrain'}
                  className={`w-full border ${errors.parrain ? 'border-danger' : 'border-border'} rounded-xl px-4 py-2 focus:outline-none ${isAffiliationCodeDisabled ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                  disabled={isAffiliationCodeDisabled}
                />
                {affiliateLoading && <div className="text-gray-500 text-xs mt-1">Vérification du code parrain...</div>}
                {affiliateName && !affiliateLoading && <div className="text-green-600 text-sm mt-1">Parrain: {affiliateName}</div>}
                {errors.parrain && <div className="text-red-500 text-xs">{errors.parrain}</div>}
              </div>
              {errors.general && <div className="text-red-500 text-xs text-center mt-2">{errors.general}</div>}
            </>
          )}
          <div className="flex justify-between mt-6 gap-2">
            {step > 0 && (
              <button onClick={handlePrev} className="bg-gray-200 text-gray-700 font-bold rounded-xl px-6 py-2">Précédent</button>
            )}
            {step < TOTAL_STEPS - 1 && (
              <button
                onClick={handleNext}
                className="bg-primary hover:bg-blue-700 text-white font-bold rounded-xl px-6 py-2 ml-auto"
              >
                Suivant
              </button>
            )}
            {step === TOTAL_STEPS - 1 && (
              <button
                onClick={handleRegister}
                disabled={loading || checkingExistence || !data.cgu || (beninSelected && !data.dataTransfer) || affiliateLoading}
                className="bg-primary hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed text-white font-bold rounded-xl px-6 py-2 ml-auto"
              >
                {loading ? 'Inscription...' : checkingExistence ? 'Vérification...' : (showRecoveryPreview ? 'S\'inscrire & Récupérer' : "S'inscrire")}
              </button>
            )}
          </div>
        </form>
        <div className="text-center text-sm text-gray-500 mt-6">
          Déjà un compte ? <a href="/connexion" className="text-primary font-semibold hover:underline">Connexion</a>
        </div>
        <div className="text-center text-sm text-gray-500 mt-2">
          Plus simple : <a href={`/signup${window.location.search}`} className="text-primary font-semibold hover:underline">créer mon compte en discutant</a>
        </div>
      </motion.div>

      <div className="w-full max-w-md px-4">
        <PublicFooter />
      </div>

      {/* Recovery Completed Notification */}
      {recoveryCompletedData && (
        <RecoveryCompletedNotification 
          isOpen={showRecoveryCompletedNotification}
          onClose={() => {
            setShowRecoveryCompletedNotification(false);
            setRecoveryCompletedData(null);
          }}
          recoveryData={recoveryCompletedData}
        />
      )}
    </motion.div>
  );
}

export default Signup;
