import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fail, ok, renderPage } from '../../test/api';

const api = vi.hoisted(() => ({
    getAppSettings: vi.fn(), generateSettingsFileUrl: vi.fn((id: string) => `https://media.test/${id}`),
    checkUserExistence: vi.fn(), checkRecoveryRegistration: vi.fn(), parseConflictError: vi.fn(() => null),
    getRecoveryNotification: vi.fn(), getAffiliationInfo: vi.fn(), resendOtpEnhanced: vi.fn(),
}));
vi.mock('../../services/SBCApiService', () => ({ sbcApiService: api }));
const auth = vi.hoisted(() => ({ register: vi.fn(), verifyOtp: vi.fn(), updateProfile: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => auth }));
const aff = vi.hoisted(() => ({ affiliationCode: null as string | null }));
vi.mock('../../contexts/AffiliationContext', () => ({ useAffiliation: () => aff }));

import SignupChat from './SignupChat';
import { DRAFT_KEY } from './signupChatLogic';

const log = () => screen.getByRole('log');
const user = userEvent.setup();

/** Types into the composer and sends. */
async function say(label: string, text: string) {
    const input = await screen.findByLabelText(label);
    await user.clear(input);
    await user.type(input, text);
    await user.click(screen.getByRole('button', { name: /Envoyer|Valider le code/ }));
}
const pick = async (name: string | RegExp) => user.click(await screen.findByRole('option', { name }));
const tap = async (name: string | RegExp) => user.click(await screen.findByRole('button', { name }));

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    aff.affiliationCode = null;
    api.getAppSettings.mockResolvedValue(ok({ termsAndConditionsPdf: { fileId: 'documents/cgu.pdf' } }));
    api.checkUserExistence.mockResolvedValue(ok({ exists: false }));
    api.checkRecoveryRegistration.mockResolvedValue(ok({ hasPendingRecoveries: false }));
    api.getRecoveryNotification.mockResolvedValue(ok({ hasRecoveries: false }));
    api.getAffiliationInfo.mockImplementation(async (code: string) => (code.toLowerCase() === 'awa237' ? ok({ name: 'Awa Events' }) : fail(404, 'No user found with this referral code')));
    auth.register.mockResolvedValue({ userId: 'u1' });
    auth.verifyOtp.mockResolvedValue(undefined);
    auth.updateProfile.mockResolvedValue(undefined);
});

async function answerSignup({ sponsor = true } = {}) {
    await acceptTerms();
    await say('Nom complet', 'Marie Claire Ngo');
    await pick(/Cameroun/);
    await say('Numéro WhatsApp', '699 12 34 56');
    await say('Adresse e-mail', 'Marie.Ngo@example.com');
    await say('Mot de passe', 'motdepasse123');
    await say('Confirmation du mot de passe', 'motdepasse123');
    if (sponsor) await say('Code parrain', 'AWA237');
}

/** After the agreements and the name: the country (Benin answers the hosting question), then the rest. */
async function answerFromCountry({ country = /Cameroun/, phone = '699123456' }: { country?: RegExp; phone?: string } = {}) {
    await pick(country);
    if (String(country).includes('Bénin')) await acceptTransfer();
    await say('Numéro WhatsApp', phone);
    await say('Adresse e-mail', 'awa@example.com');
    await say('Mot de passe', 'motdepasse123');
    await say('Confirmation du mot de passe', 'motdepasse123');
    await say('Code parrain', 'AWA237');
}

const privacyBox = () => screen.findByRole('checkbox', { name: /conditions d’utilisation et la politique de confidentialité/ });
const transferBox = () => screen.queryByRole('checkbox', { name: /hébergées et traitées hors du Bénin/ });

/** The first question: one box, the terms and privacy policy. */
async function acceptTerms() {
    await user.click(await privacyBox());
    await tap('J’accepte');
}

/** Benin only, right after the country: the hosting outside Benin. */
async function acceptTransfer() {
    await user.click(await screen.findByRole('checkbox', { name: /hébergées et traitées hors du Bénin/ }));
    await tap('J’accepte');
}

describe('sign-up chat', () => {
    it('asks everything the form asked, then creates the account with the same payload', async () => {
        renderPage(<SignupChat pace={0} />, '/signup');
        await answerSignup();
        expect(await within(log()).findByText('Votre parrain : Awa Events ✅')).toBeInTheDocument();
        expect(await within(log()).findByText(/récapitulatif/)).toBeInTheDocument();
        await tap('Créer mon compte');
        await waitFor(() => expect(auth.register).toHaveBeenCalledWith({
            email: 'marie.ngo@example.com', password: 'motdepasse123', name: 'Marie Claire Ngo',
            phoneNumber: '+237699123456', referrerCode: 'AWA237', country: 'CM',
            consents: { privacy: true, dataTransfer: false },
        }));
        expect(await within(log()).findByText(/code de 6 caractères par e-mail/)).toBeInTheDocument();
        // The password never reaches storage.
        expect(JSON.stringify({ ...localStorage })).not.toContain('motdepasse123');
    });

    it('checks the code, then saves the optional profile like the old profile page', async () => {
        renderPage(<SignupChat pace={0} />, '/signup');
        await answerSignup();
        await tap('Créer mon compte');
        await say('Code de vérification', 'd4cqrl');
        await waitFor(() => expect(auth.verifyOtp).toHaveBeenCalledWith('u1', 'd4cqrl'));
        await tap('Oui, allons-y');
        await tap(/Une femme/);
        await tap('Passer cette question');           // birth date
        await pick('Littoral');                         // Cameroon has regions
        await tap('Passer cette question');           // profession
        await tap('Français');
        await tap(/Football/);
        await tap('Valider (1)');
        await waitFor(() => expect(auth.updateProfile).toHaveBeenCalledWith({
            sex: 'female', region: 'Littoral', language: ['fr'], interests: ['Football'],
        }));
        expect(localStorage.getItem('profileCompletionDone')).toBe('true');
        expect(await screen.findByRole('button', { name: 'Continuer' })).toBeInTheDocument();
    });

    it('member sign-up signed in at once (email verified after payment): no code asked', async () => {
        auth.register.mockResolvedValue({ userId: 'u1', signedIn: true });
        renderPage(<SignupChat pace={0} />, '/signup');
        await answerSignup();
        await tap('Créer mon compte');
        expect(await within(log()).findByText(/Votre compte est créé/)).toBeInTheDocument();
        expect(within(log()).queryByText(/code de 6 caractères par e-mail/)).toBeNull();
        expect(auth.verifyOtp).not.toHaveBeenCalled();
        expect(await screen.findByRole('button', { name: 'Oui, allons-y' })).toBeInTheDocument();
    });

    it('refuses an e-mail that already has an account, and offers to log in', async () => {
        api.checkUserExistence.mockImplementation(async (q: { email?: string }) => ok({ exists: !!q.email }));
        renderPage(<SignupChat pace={0} />, '/signup');
        await acceptTerms();
        await say('Nom complet', 'Paul Biya');
        await pick(/Cameroun/);
        await say('Numéro WhatsApp', '699123456');
        await say('Adresse e-mail', 'taken@example.com');
        expect(await within(log()).findByText(/déjà utilisée par un compte SBC/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Me connecter' })).toBeInTheDocument();
        expect(screen.getByLabelText('Adresse e-mail')).toBeInTheDocument(); // asked again
    });

    it('refuses a WhatsApp number that already has an account and reveals the masked e-mail attached to it', async () => {
        api.checkUserExistence.mockImplementation(async (q: { phoneNumber?: string }) =>
            ok(q.phoneNumber ? { exists: true, maskedEmail: 'ma***@example.com' } : { exists: false })
        );
        renderPage(<SignupChat pace={0} />, '/signup');
        await acceptTerms();
        await say('Nom complet', 'Paul Biya');
        await pick(/Cameroun/);
        await say('Numéro WhatsApp', '699123456');
        expect(await within(log()).findByText(/ma\*\*\*@example\.com/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Me connecter' })).toBeInTheDocument();
        expect(screen.getByLabelText('Numéro WhatsApp')).toBeInTheDocument(); // asked again
    });

    it('takes the sponsor from the invitation link and does not ask for it', async () => {
        aff.affiliationCode = 'awa237';
        renderPage(<SignupChat pace={0} />, '/signup');
        expect(await within(log()).findByText('Vous avez été parrainé(e) par Awa Events 🎉')).toBeInTheDocument();
        expect(screen.getByText('Question 1 sur 7')).toBeInTheDocument();
        await answerSignup({ sponsor: false });
        await tap('Créer mon compte');
        await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({ referrerCode: 'awa237' })));
    });

    // APDP's letter of 2026-12-17: consent comes with the first sign-up, before any personal data.
    it('asks the agreements before anything else, and nothing reaches the server first', async () => {
        renderPage(<SignupChat pace={0} />, '/signup');
        expect(await within(log()).findByText(/Avant de commencer, lisez les/)).toBeInTheDocument();
        const privacy = await privacyBox();
        expect(transferBox()).not.toBeInTheDocument();
        expect(screen.queryByLabelText('Nom complet')).not.toBeInTheDocument();
        const accept = screen.getByRole('button', { name: 'J’accepte' });
        expect(accept).toBeDisabled();
        await user.click(privacy);
        expect(accept).toBeEnabled();
        expect(api.checkUserExistence).not.toHaveBeenCalled();
        expect(api.checkRecoveryRegistration).not.toHaveBeenCalled();
        await user.click(accept);
        expect(await within(log()).findByText(/quel est votre nom complet/)).toBeInTheDocument();
    });

    it('a sign-up left half-way by an older build (agreements asked last) starts again with the agreements', async () => {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({
            answers: { name: 'Awa Diallo', country: 'Cameroun', dialCountry: 'Cameroun', phone: '699123456', email: 'awa@example.com', sponsor: '', terms: false, dataTransfer: false },
            done: ['name', 'country', 'phone', 'email'],
        }));
        renderPage(<SignupChat pace={0} />, '/signup');
        expect(await within(log()).findByText(/Avant de commencer, lisez les/)).toBeInTheDocument();
        await acceptTerms();
        expect(await screen.findByLabelText('Mot de passe')).toBeInTheDocument(); // then where it stopped
    });

    it('outside Benin, asks only for the terms and privacy policy, and sends no hosting agreement', async () => {
        renderPage(<SignupChat pace={0} />, '/signup');
        await acceptTerms();
        await say('Nom complet', 'Awa Diallo');
        await answerFromCountry();
        expect(within(log()).queryByText(/Pour un compte au Bénin/)).not.toBeInTheDocument();
        await tap('Créer mon compte');
        await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({
            country: 'CM', consents: { privacy: true, dataTransfer: false },
        })));
    });

    it('in Benin, asks the hosting outside Benin right after the country, before the number reaches the server', async () => {
        renderPage(<SignupChat pace={0} />, '/signup');
        const privacy = await privacyBox();
        // The official CGU PDF from the settings, in a new tab.
        const cgu = within(privacy.closest('label')!).getByRole('link', { name: 'conditions d’utilisation' });
        await waitFor(() => expect(cgu).toHaveAttribute('href', 'https://media.test/documents/cgu.pdf'));
        expect(cgu).toHaveAttribute('target', '_blank');
        expect(within(privacy.closest('label')!).getByRole('link', { name: 'politique de confidentialité' })).toHaveAttribute('href', '/confidentialite');
        await acceptTerms();
        await say('Nom complet', 'Awa Diallo');
        await pick(/Bénin/);
        expect(await within(log()).findByText(/Pour un compte au Bénin, la loi demande votre accord/)).toBeInTheDocument();
        expect(screen.queryByLabelText('Numéro WhatsApp')).not.toBeInTheDocument();
        expect(screen.queryByRole('checkbox', { name: /politique de confidentialité/ })).not.toBeInTheDocument();
        const accept = screen.getByRole('button', { name: 'J’accepte' });
        expect(accept).toBeDisabled();
        await user.click(screen.getByRole('checkbox', { name: /hébergées et traitées hors du Bénin \(serveurs en Allemagne\)/ }));
        expect(accept).toBeEnabled();
        expect(api.checkUserExistence).not.toHaveBeenCalled();
        await user.click(accept);
        await say('Numéro WhatsApp', '97123456');
        await say('Adresse e-mail', 'awa@example.com');
        await say('Mot de passe', 'motdepasse123');
        await say('Confirmation du mot de passe', 'motdepasse123');
        await say('Code parrain', 'AWA237');
        await tap('Créer mon compte');
        await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({
            phoneNumber: '+22997123456', country: 'BJ', consents: { privacy: true, dataTransfer: true },
        })));
    });

    it('sends no hosting agreement when a member accepted it as Benin, then changed country', async () => {
        renderPage(<SignupChat pace={0} />, '/signup');
        await acceptTerms();
        await say('Nom complet', 'Awa Diallo');
        await answerFromCountry({ country: /Bénin/, phone: '97123456' });
        await tap(/^Pays/);
        await pick(/Cameroun/);
        await tap('Créer mon compte');
        await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({
            country: 'CM', consents: { privacy: true, dataTransfer: false },
        })));
    });

    it('asks for the hosting agreement as soon as a member switches to Benin from the summary', async () => {
        renderPage(<SignupChat pace={0} />, '/signup');
        await acceptTerms();
        await say('Nom complet', 'Awa Diallo');
        await answerFromCountry();
        await tap(/^Pays/);
        await pick(/Bénin/);
        expect(await within(log()).findByText(/Pour un compte au Bénin, la loi demande votre accord/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Créer mon compte' })).not.toBeInTheDocument();
        await acceptTransfer();
        await tap('Créer mon compte');
        await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({
            country: 'BJ', consents: { privacy: true, dataTransfer: true },
        })));
    });

    it('links the /conditions page when no CGU PDF is configured', async () => {
        api.getAppSettings.mockResolvedValue(ok({}));
        renderPage(<SignupChat pace={0} />, '/signup');
        const privacy = await screen.findByRole('checkbox', { name: /conditions d’utilisation et la politique de confidentialité/ });
        const cgu = within(privacy.closest('label')!).getByRole('link', { name: 'conditions d’utilisation' });
        await waitFor(() => expect(api.getAppSettings).toHaveBeenCalled());
        expect(cgu).toHaveAttribute('href', '/conditions');
        expect(cgu).toHaveAttribute('target', '_blank');
    });

    it('asks the password again when the confirmation differs', async () => {
        renderPage(<SignupChat pace={0} />, '/signup');
        await acceptTerms();
        await say('Nom complet', 'Jean Paul');
        await pick(/Cameroun/);
        await say('Numéro WhatsApp', '699123456');
        await say('Adresse e-mail', 'jp@example.com');
        await say('Mot de passe', 'motdepasse123');
        await say('Confirmation du mot de passe', 'autrechose1');
        expect(await within(log()).findByText(/ne correspondent pas/)).toBeInTheDocument();
        expect(await screen.findByLabelText('Mot de passe')).toBeInTheDocument();
    });

    it('still requires the parrain code without ?annonceur=1: no way to skip it', async () => {
        renderPage(<SignupChat pace={0} />, '/signup');
        expect(await screen.findByText('Créer un compte')).toBeInTheDocument();
        await acceptTerms();
        await say('Nom complet', 'Marie Claire Ngo');
        await pick(/Cameroun/);
        await say('Numéro WhatsApp', '699123456');
        await say('Adresse e-mail', 'marie@example.com');
        await say('Mot de passe', 'motdepasse123');
        await say('Confirmation du mot de passe', 'motdepasse123');
        expect(await within(log()).findByText(/Quel est le code de votre parrain/)).toBeInTheDocument();
        await screen.findByLabelText('Code parrain');
        expect(screen.queryByRole('button', { name: 'Je n’ai pas de code' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Envoyer' })).toBeDisabled();
    });

    it('says the code is wrong, not "wrong password", when verification fails', async () => {
        auth.verifyOtp.mockRejectedValueOnce(new Error('Mot de passe ou email incorrect'));
        renderPage(<SignupChat pace={0} />, '/signup');
        await answerSignup();
        await tap('Créer mon compte');
        await say('Code de vérification', 'ABCDEF');
        expect(await within(log()).findByText(/Ce code ne correspond pas ou a expiré/)).toBeInTheDocument();
    });
});

// Rufus (2026-11-13): an advertiser launches a campaign without buying the SBC pack.
describe('advertiser sign-up (/signup?annonceur=1)', () => {
    /** Up to the parrain question, which an advertiser may skip. */
    async function answerUntilSponsor() {
        await acceptTerms();
        await say('Nom complet', 'Awa Pub');
        await pick(/Cameroun/);
        await say('Numéro WhatsApp', '699123456');
        await say('Adresse e-mail', 'awa.pub@gmail.com');
        await say('Mot de passe', 'motdepasse123');
        await say('Confirmation du mot de passe', 'motdepasse123');
    }

    it('says it is an advertiser account, lets the parrain be empty, and sends signupIntent', async () => {
        renderPage(<SignupChat pace={0} />, '/signup?annonceur=1');
        expect(await screen.findByText('Créer un compte annonceur')).toBeInTheDocument();
        expect(await within(log()).findByText(/sans acheter de pack SBC/)).toBeInTheDocument();
        await answerUntilSponsor();
        expect(await within(log()).findByText(/Un membre SBC vous a recommandé/)).toBeInTheDocument();
        await tap('Je n’ai pas de code');
        expect(await within(log()).findByText('Aucun')).toBeInTheDocument(); // the parrain row of the summary
        await tap('Créer mon compte');
        await waitFor(() => expect(auth.register).toHaveBeenCalledWith({
            email: 'awa.pub@gmail.com', password: 'motdepasse123', name: 'Awa Pub',
            phoneNumber: '+237699123456', referrerCode: undefined, country: 'CM',
            consents: { privacy: true, dataTransfer: false }, signupIntent: 'annonceur',
        }));
        // Kept for a reload during the code step (registering clears the URL).
        expect(JSON.parse(sessionStorage.getItem('signupChatPending')!)).toMatchObject({ userId: 'u1', annonceur: true });

        await say('Code de vérification', 'd4cqrl');
        await waitFor(() => expect(auth.verifyOtp).toHaveBeenCalledWith('u1', 'd4cqrl'));
        expect(await within(log()).findByText(/Votre compte annonceur est créé/)).toBeInTheDocument();
        // No member profile questions: straight to the campaign.
        expect(screen.queryByRole('button', { name: 'Oui, allons-y' })).not.toBeInTheDocument();
        expect(await screen.findByRole('button', { name: 'Créer mon annonce' })).toBeInTheDocument();
    });

    it('keeps the parrain of an invitation link', async () => {
        aff.affiliationCode = 'awa237';
        renderPage(<SignupChat pace={0} />, '/signup?annonceur=1&affiliationCode=awa237');
        expect(await within(log()).findByText('Vous avez été parrainé(e) par Awa Events 🎉')).toBeInTheDocument();
        await answerUntilSponsor();
        await tap('Créer mon compte');
        await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({
            referrerCode: 'awa237', signupIntent: 'annonceur',
        })));
    });

    it('still checks a code that is given, and uses it', async () => {
        renderPage(<SignupChat pace={0} />, '/signup?annonceur=1');
        await answerUntilSponsor();
        await say('Code parrain', 'FAUX99');
        await waitFor(() => expect(api.getAffiliationInfo).toHaveBeenCalledWith('FAUX99'));
        // Refused: asked again, and the way out is offered again.
        expect(await screen.findByRole('button', { name: 'Je n’ai pas de code' })).toBeInTheDocument();
        expect(within(log()).queryByText(/Votre parrain :/)).not.toBeInTheDocument();
        await say('Code parrain', 'AWA237');
        expect(await within(log()).findByText('Votre parrain : Awa Events ✅')).toBeInTheDocument();
        await tap('Créer mon compte');
        await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({
            referrerCode: 'AWA237', signupIntent: 'annonceur',
        })));
    });

    it('offers « Je n’ai pas de code » again after a wrong code', async () => {
        renderPage(<SignupChat pace={0} />, '/signup?annonceur=1');
        await answerUntilSponsor();
        await say('Code parrain', 'FAUX99');
        await tap('Je n’ai pas de code');
        await tap('Créer mon compte');
        await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({
            referrerCode: undefined, signupIntent: 'annonceur',
        })));
    });

    it('remembers the advertiser account through a reload at the code step', async () => {
        sessionStorage.setItem('signupChatPending', JSON.stringify({
            userId: 'u1', email: 'awa.pub@gmail.com', phone: '+237 699 123 456', name: 'Awa Pub', country: 'Cameroun', annonceur: true,
        }));
        renderPage(<SignupChat pace={0} />, '/signup'); // the query string is gone after registering
        await say('Code de vérification', 'd4cqrl');
        expect(await within(log()).findByText(/Votre compte annonceur est créé/)).toBeInTheDocument();
        expect(await screen.findByRole('button', { name: 'Créer mon annonce' })).toBeInTheDocument();
    });
});
