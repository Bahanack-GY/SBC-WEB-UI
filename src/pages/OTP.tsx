import { useState, useEffect } from 'react';
import { useOtpInput } from '../hooks/useOtpInput';
import { useLocation, useNavigate } from 'react-router-dom';
import Security from '../assets/icon/Data-security.png';
import BackButton from '../components/common/BackButton';
import { useAuth } from '../contexts/AuthContext';
import { sbcApiService } from '../services/SBCApiService';
import { handleApiResponse } from '../utils/apiHelpers';
import { motion } from 'motion/react';
import { ANNONCEUR_HOME } from '../utils/annonceur';
import WithdrawalAppCodeForm from '../components/security/WithdrawalAppCodeForm';
import { clearPendingWithdrawalCode, loadPendingWithdrawalCode, savePendingWithdrawalCode } from '../utils/pendingWithdrawalCode';

/**
 * Matches the server's per-account cooldown. "Renvoyer" used to have none —
 * it was disabled only while the request was in flight — so a user waiting on a
 * slow email tapped it every few seconds, each tap mailing a new code and
 * making the mail server slower still (2026-09-26: one address got 10 codes in
 * five minutes, some 6 seconds apart).
 */
const RESEND_COOLDOWN_SECONDS = 60;

const formatWait = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function OTP() {
  const { otp, inputs, handleChange, handleKeyDown, handlePaste, code: otpCode } = useOtpInput();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const { verifyOtp: authVerifyOtp, user } = useAuth();
  const [showModal, setShowModal] = useState(false);
  const [modalContent, setModalContent] = useState<{ type: 'success' | 'error' | 'confirm', message: string, onConfirm?: () => void } | null>(null);
  const [showMethodModal, setShowMethodModal] = useState(false);

  // A withdrawal waiting for its code is also kept on the device: when Android closes the
  // browser while the member reads the code in the authenticator app, the reloaded page can
  // lose its navigation state, and it used to send them away (utils/pendingWithdrawalCode.ts).
  const [resumed] = useState(() => (location.state ? null : loadPendingWithdrawalCode(user?.id)));
  const pageState = location.state || (resumed ? {
    withdrawalId: resumed.withdrawalId,
    withdrawalAmount: resumed.withdrawalAmount,
    withdrawalCurrency: resumed.withdrawalCurrency,
    confirmWith: resumed.confirmWith,
    flow: 'withdrawal',
  } : {});

  // Get data from navigation state, including withdrawalId, amount, and currency
  const { userId: userIdFromState, email: emailFromState, fromRegistration, fromLogin, withdrawalId, withdrawalAmount, withdrawalCurrency, flow, resendAfterSeconds, annonceur, confirmWith } = pageState;

  useEffect(() => {
    if (location.state?.withdrawalId) {
      savePendingWithdrawalCode({ withdrawalId, withdrawalAmount, withdrawalCurrency, confirmWith, userId: user?.id ?? null });
    }
    // Saved once per withdrawal; the member's id only narrows who may resume it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [withdrawalId]);

  // A withdrawal of a member who has the authenticator app is confirmed with the app's code:
  // nothing is e-mailed (Security plan Phase 3). Known from the withdrawal answer (confirmWith),
  // else asked (the Wallet form and the transaction history open this page too).
  const [viaApp, setViaApp] = useState<boolean | null>(!withdrawalId ? false : confirmWith === 'authenticator' ? true : null);
  useEffect(() => {
    if (viaApp !== null) return;
    let gone = false;
    sbcApiService.getAuthenticatorStatus()
      .then(r => { if (!gone) setViaApp(!!handleApiResponse(r)?.enabled); })
      .catch(() => { if (!gone) setViaApp(false); });
    return () => { gone = true; };
  }, [viaApp]);

  // A code was sent on the way here, so the cooldown starts now. Login passes the
  // server's own figure, which can be longer when it sent nothing new.
  const [resendIn, setResendIn] = useState<number>(
    typeof resendAfterSeconds === 'number' && resendAfterSeconds > 0 ? resendAfterSeconds : RESEND_COOLDOWN_SECONDS,
  );
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(s => Math.max(s - 1, 0)), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);
  // Prioritize email from state, then from search params (for legacy/direct links), then from userId for login/registration
  const currentEmail = emailFromState || new URLSearchParams(location.search).get('email') || (fromLogin || fromRegistration ? userIdFromState : '');
  const actualUserId = (fromLogin || fromRegistration) ? userIdFromState : undefined; // Only use userId for login/registration

  useEffect(() => {
    // If not from any known flow (registration, login, withdrawal, or passwordReset), redirect
    if (!actualUserId && !currentEmail && !withdrawalId && flow !== 'passwordReset') {
      navigate('/connexion'); // Or appropriate fallback
    }
  }, [actualUserId, currentEmail, withdrawalId, flow, navigate]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();

    if (otpCode.length !== 6) {
      setError('Veuillez entrer le code complet');
      return;
    }

    setLoading(true);
    setError('');

    try {
      if (flow === 'passwordReset') { // Handle password reset flow: verify OTP and get reset token
        const response = await sbcApiService.verifyPasswordResetOtp(currentEmail, otpCode);
        const result = handleApiResponse(response);

        // Store the password reset token and navigate to reset password page
        const passwordResetToken = result.passwordResetToken;
        navigate('/reset-password', {
          state: {
            email: currentEmail,
            passwordResetToken: passwordResetToken
          }
        });
      } else if (withdrawalId) { // Existing withdrawal flow
        const response = await sbcApiService.verifyWithdrawal({
          transactionId: withdrawalId,
          verificationCode: otpCode,
        });
        handleApiResponse(response);
        clearPendingWithdrawalCode();
        setModalContent({ type: 'success', message: 'Retrait vérifié. Votre paiement est en cours de traitement.' });
        setShowModal(true);
        navigate('/transaction-confirmation', { state: { transactionId: withdrawalId, withdrawalAmount, withdrawalCurrency } });
      } else if (fromRegistration || fromLogin) { // Existing login/registration flow
        // For these flows, userId is indeed needed and comes from state
        await authVerifyOtp(actualUserId, otpCode);
        // SSO flow: if the user reached /otp via /sso/authorize → /connexion
        // (or via /signup), send them back to the consent screen with all
        // the original query params instead of dropping them on /.
        const ssoReturnTo = sessionStorage.getItem('sso_return_to');
        if (ssoReturnTo) {
          sessionStorage.removeItem('sso_return_to');
          window.location.replace(ssoReturnTo);
          return;
        }
        // An advertiser account (sign-up form, ?annonceur=1) has no pack to buy:
        // straight to the advertiser space.
        navigate(annonceur ? ANNONCEUR_HOME : '/');
      } else {
        // Fallback for unknown contexts
        setError('Contexte de vérification OTP inconnu. Veuillez recommencer le processus.');
        return;
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = () => {
    if (resendIn > 0) return;
    // Show method selection modal first
    setShowMethodModal(true);
  };

  /**
   * A 429 means the server would not send another code yet. It says for how
   * long, so count that down instead of showing a failure the user will just
   * tap past. Returns true when it handled the response.
   */
  const handleThrottled = (response: { statusCode: number; body?: { message?: string; retryAfterSeconds?: number } }) => {
    if (response.statusCode !== 429) return false;
    setResendIn(response.body?.retryAfterSeconds ?? RESEND_COOLDOWN_SECONDS);
    setError(response.body?.message || 'Un code vous a déjà été envoyé. Vérifiez votre boîte mail (et les spams).');
    return true;
  };

  const handleResendWithMethod = async (method: 'email' | 'whatsapp') => {
    setLoading(true);
    setError('');
    setShowMethodModal(false);

    try {
      if (flow === 'passwordReset') { // Handle resending OTP for password reset
        const response = await sbcApiService.requestPasswordResetOtp(currentEmail, method);
        if (handleThrottled(response)) return;
        handleApiResponse(response);
        setResendIn(RESEND_COOLDOWN_SECONDS);
        const methodText = method === 'whatsapp' ? 'WhatsApp' : 'email';
        setModalContent({ type: 'success', message: `Code renvoyé via ${methodText} ! Veuillez vérifier.` });
        setShowModal(true);
      } else if (fromRegistration || fromLogin) { // Handle resending OTP for registration/login
        if (!actualUserId) {
          setError('Session expirée. Veuillez réessayer de vous connecter.');
          return;
        }
        const purpose = fromRegistration ? 'register' : 'login';
        const response = await sbcApiService.resendOtpEnhanced({
          userId: actualUserId,
          identifier: currentEmail,
          purpose,
          channel: method
        });
        if (handleThrottled(response)) return;
        handleApiResponse(response);
        setResendIn(RESEND_COOLDOWN_SECONDS);
        const methodText = method === 'whatsapp' ? 'WhatsApp' : 'email';
        setModalContent({ type: 'success', message: `Code renvoyé via ${methodText} ! Veuillez vérifier.` });
        setShowModal(true);
      } else if (withdrawalId && withdrawalAmount !== undefined) { // Handle resending OTP for withdrawal
        // For withdrawal, we typically use WhatsApp, but we can still respect user choice
        const response = await sbcApiService.initiateWithdrawal(withdrawalAmount);
        const result = handleApiResponse(response);
        setResendIn(RESEND_COOLDOWN_SECONDS);
        setModalContent({ type: 'success', message: result.message || 'Code de retrait renvoyé ! Veuillez vérifier votre téléphone.' });
        setShowModal(true);
      } else {
        setError('Impossible de renvoyer l\'OTP. Informations manquantes.');
        return;
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Échec du renvoi de l\'OTP');
    } finally {
      setLoading(false);
    }
  };

  if (withdrawalId && viaApp !== false) {
    return (
      <>
        <div className="flex items-center mb-4 px-3">
          <BackButton />
          <h3 className="text-xl font-medium text-center w-full text-gray-900">Verification</h3>
        </div>
        <div className="min-h-screen flex flex-col items-center justify-center bg-white px-4">
          <img src={Security} alt="Analyse" className="size-44 mb-6 mx-auto" />
          {viaApp === null ? (
            <p className="text-sm text-gray-500" role="status">Chargement…</p>
          ) : (
            <WithdrawalAppCodeForm
              transactionId={withdrawalId}
              amount={withdrawalAmount}
              currency={withdrawalCurrency}
              onConfirmed={() => { clearPendingWithdrawalCode(); navigate('/transaction-confirmation', { state: { transactionId: withdrawalId, withdrawalAmount, withdrawalCurrency } }); }}
            />
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <div className="flex items-center mb-4 px-3">
        <BackButton />
        <h3 className="text-xl font-medium text-center w-full text-gray-900">Verification</h3>
      </div>
      <div className="min-h-screen flex flex-col items-center justify-center bg-white px-4">
        <img src={Security} alt="Analyse" className="size-44 mb-6 mx-auto" />
        <form onSubmit={handleVerify} className="w-full max-w-xs flex flex-col items-center">
          <div className="text-center mb-2 font-semibold text-lg text-gray-800">
            {fromLogin ? 'Connexion - Code de vérification' :
              withdrawalId ? 'Retrait - Code de vérification' :
                flow === 'passwordReset' ? 'Réinitialisation mot de passe - Code de vérification' :
                  'Entrez le code de vérification envoyé à'}
          </div>
          <div className="text-center text-gray-600 mb-1">{currentEmail || 'votre numéro enregistré'}</div>
          {(fromLogin || withdrawalId || flow === 'passwordReset') && ( // Updated condition to include passwordReset
            <div className="text-center text-sm text-gray-500 mb-2">
              Un code de vérification a été envoyé à votre {currentEmail ? 'email' : 'numéro de téléphone'} pour finaliser la {fromLogin ? 'connexion' : withdrawalId ? 'demande de retrait' : 'réinitialisation du mot de passe'}.
            </div>
          )}
          <div className="text-center text-xs text-amber-600 bg-amber-50 border border-border rounded-lg px-3 py-2 mb-2">
            Si vous ne trouvez pas l'email, vérifiez votre dossier spam ou courrier indésirable.
          </div>
          {error && (
            <div className="text-center text-red-500 text-sm mb-2">{error}</div>
          )}
          <div className="flex justify-center gap-2 my-4">
            {otp.map((val, i) => (
              <input data-openreplay-hidden=""
                key={i}
                ref={el => { inputs.current[i] = el; }}
                type="text"
                inputMode="text"
                autoComplete="one-time-code"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={val}
                onFocus={e => e.target.select()}
                                onChange={e => handleChange(i, e.target.value)}
                onKeyDown={e => handleKeyDown(i, e)}
                onPaste={e => handlePaste(i, e)}
                className="w-12 h-12 text-center text-2xl border-2 border-border rounded-lg focus:outline-none focus:border-primary bg-white font-mono"
                autoFocus={i === 0}
              />
            ))}
          </div>
          <div className="text-xs text-gray-500 mb-4">
            Vous n'avez pas reçu le code ?
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={loading || resendIn > 0}
              className="text-primary font-semibold cursor-pointer hover:underline disabled:opacity-50 disabled:no-underline disabled:cursor-default bg-transparent tabular-nums"
            >
              {resendIn > 0 ? `Renvoyer dans ${formatWait(resendIn)}` : 'Renvoyer'}
            </button>
          </div>
          <button
            type="submit"
            disabled={loading || otpCode.length !== 6}
            className="w-full bg-primary text-white rounded-xl py-3 font-bold hover:bg-blue-800 disabled:bg-blue-400 disabled:cursor-not-allowed transition-colors text-lg"
          >
            {loading ? 'Vérification...' : 'Vérifier'}
          </button>
        </form>
      </div>
      {showModal && modalContent && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="bg-white rounded-2xl p-6 w-[90vw] max-w-sm text-gray-900 relative border border-border"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: 'spring', bounce: 0.2 }}
          >
            <h4 className={`text-lg font-bold mb-4 text-center ${modalContent.type === 'success' ? 'text-green-600' :
              modalContent.type === 'error' ? 'text-red-600' : 'text-gray-800'
              }`}>
              {modalContent.type === 'success' ? 'Succès' :
                modalContent.type === 'error' ? 'Erreur' : 'Confirmation'}
            </h4>
            <p className="text-sm text-gray-700 text-center mb-4">
              {modalContent.message}
            </p>
            {modalContent.type === 'confirm' ? (
              <div className="flex gap-3 mt-2">
                <button
                  type="button"
                  className="flex-1 bg-red-500 text-white rounded-xl py-2 font-bold hover:bg-red-600 transition-colors"
                  onClick={() => {
                    modalContent.onConfirm?.();
                    setShowModal(false);
                  }}
                >
                  Confirmer
                </button>
                <button
                  type="button"
                  className="flex-1 bg-gray-200 text-gray-700 rounded-xl py-2 font-bold hover:bg-gray-300 transition-colors"
                  onClick={() => setShowModal(false)}
                >
                  Annuler
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="w-full bg-blue-500 text-white rounded-xl py-2 font-bold hover:bg-blue-600 transition-colors"
                onClick={() => setShowModal(false)}
              >
                Fermer
              </button>
            )}
          </motion.div>
        </motion.div>
      )}

      {/* Method Selection Modal */}
      {showMethodModal && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="bg-white rounded-2xl p-6 w-[90vw] max-w-sm text-gray-900 relative border border-border"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: 'spring', bounce: 0.2 }}
          >
            <h4 className="text-lg font-bold mb-4 text-center text-blue-600">
              📬 Choisir la méthode de réception
            </h4>
            <p className="text-sm text-gray-700 text-center mb-6">
              {/* WhatsApp codes are unavailable (Meta rejected our templates). */}
              Le nouveau code vous sera envoyé par email.
            </p>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => handleResendWithMethod('email')}
                disabled={loading}
                className="w-full flex items-center gap-3 p-4 border-2 border-border rounded-xl hover:border-primary hover:bg-blue-50 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="text-2xl">📧</span>
                <div className="text-left">
                  <div className="font-medium text-gray-800">Email</div>
                  <div className="text-sm text-gray-500">Recevoir le code par email</div>
                </div>
              </button>

            </div>

            <button
              type="button"
              onClick={() => setShowMethodModal(false)}
              disabled={loading}
              className="w-full mt-4 bg-gray-200 text-gray-700 rounded-xl py-2 font-bold hover:bg-gray-300 transition-colors disabled:opacity-50"
            >
              Annuler
            </button>
          </motion.div>
        </motion.div>
      )}
    </>
  );
}

export default OTP;