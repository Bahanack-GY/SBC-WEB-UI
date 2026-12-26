import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { ok, renderPage } from '../test/api';

const api = vi.hoisted(() => ({
    getAppSettings: vi.fn(), generateSettingsFileUrl: vi.fn((id: string) => `https://media.test/${id}`),
    getAffiliationInfo: vi.fn(), checkUserExistence: vi.fn(), checkRecoveryRegistration: vi.fn(),
    parseConflictError: vi.fn(() => null), getRecoveryNotification: vi.fn(),
}));
vi.mock('../services/SBCApiService', () => ({ sbcApiService: api }));
const auth = vi.hoisted(() => ({ register: vi.fn() }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }));
const aff = vi.hoisted(() => ({ affiliationCode: 'awa237' as string | null }));
vi.mock('../contexts/AffiliationContext', () => ({ useAffiliation: () => aff }));

import Signup from './Signup';

const user = userEvent.setup();

beforeEach(() => {
    localStorage.clear();
    aff.affiliationCode = 'awa237';
    api.getAppSettings.mockResolvedValue(ok({ termsAndConditionsPdf: { fileId: 'documents/cgu.pdf' } }));
    api.getAffiliationInfo.mockResolvedValue(ok({ name: 'Awa Events' }));
    api.checkUserExistence.mockResolvedValue(ok({ exists: false }));
    api.checkRecoveryRegistration.mockResolvedValue(ok({ hasPendingRecoveries: false }));
    api.getRecoveryNotification.mockResolvedValue(ok({ hasRecoveries: false }));
    auth.register.mockResolvedValue({ userId: 'u1' });
});

const privacyBox = () => screen.getByRole('checkbox', { name: /conditions d'utilisation et la politique de confidentialité/ });

/** Step 1 of 2 (the agreements first), then the country and the number of step 2; in Benin, the hosting box between them. */
async function fillForm(country: string, { transfer = true }: { transfer?: boolean } = {}) {
    await user.click(privacyBox());
    await user.type(screen.getByPlaceholderText('Ex: Jean Paul'), 'Marie Ngo');
    await user.type(screen.getByPlaceholderText('Ex: Jeanpierre@gmail.com'), 'marie@example.com');
    await user.type(screen.getByPlaceholderText('Mot de passe'), 'motdepasse123');
    await user.type(screen.getByPlaceholderText('Confirmer mot de passe'), 'motdepasse123');
    await user.click(screen.getByRole('button', { name: 'Suivant' }));
    await user.selectOptions(await screen.findByDisplayValue('Sélectionner le pays'), country);
    if (country === 'Bénin' && transfer) await user.click(transferBox()!);
    await user.type(screen.getByPlaceholderText('Ex: 675090755'), '699123456');
}

const transferBox = () => screen.queryByRole('checkbox', { name: /hors du Bénin \(serveurs en Allemagne\)/ });

describe('sign-up form (/signup/formulaire)', () => {
    it('never keeps the passwords in storage', async () => {
        renderPage(<Signup />, '/signup/formulaire');
        await fillForm('Cameroun');
        // The draft for the next visit is written, without the passwords.
        expect(localStorage.getItem('signupFormData')).toContain('marie@example.com');
        expect(localStorage.getItem('signupFormData')).not.toContain('motdepasse123');
    });

    // APDP's letter of 2026-12-17: consent comes with the first sign-up, before any personal data.
    it('asks the agreements first: the fields stay locked and nothing reaches the server until they are accepted', async () => {
        renderPage(<Signup />, '/signup/formulaire');
        const name = screen.getByPlaceholderText('Ex: Jean Paul');
        expect(name).toBeDisabled();
        expect(screen.getByPlaceholderText('Ex: Jeanpierre@gmail.com')).toBeDisabled();
        await user.click(screen.getByRole('button', { name: 'Suivant' }));
        expect(await screen.findByText('Acceptez les conditions pour commencer.')).toBeInTheDocument();
        expect(api.checkUserExistence).not.toHaveBeenCalled();
        expect(api.checkRecoveryRegistration).not.toHaveBeenCalled();
        await user.click(privacyBox());
        expect(name).toBeEnabled();
    });

    it('outside Benin, asks only for the terms and privacy policy, and sends no hosting agreement', async () => {
        renderPage(<Signup />, '/signup/formulaire');
        await fillForm('Cameroun');
        const register = screen.getByRole('button', { name: "S'inscrire" });
        expect(transferBox()).not.toBeInTheDocument();
        await waitFor(() => expect(register).toBeEnabled());
        await user.click(register);
        await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({
            email: 'marie@example.com', country: 'CM', consents: { privacy: true, dataTransfer: false },
        })));
    });

    it('in Benin, needs both agreements and sends them with the account', async () => {
        renderPage(<Signup />, '/signup/formulaire');
        await waitFor(() => expect(screen.getByRole('link', { name: "conditions d'utilisation" })).toHaveAttribute('href', 'https://media.test/documents/cgu.pdf'));
        expect(screen.getByRole('link', { name: 'politique de confidentialité' })).toHaveAttribute('href', '/confidentialite');
        await fillForm('Bénin', { transfer: false });
        const register = screen.getByRole('button', { name: "S'inscrire" });
        expect(register).toBeDisabled();
        await user.click(transferBox()!);
        await waitFor(() => expect(register).toBeEnabled());
        await user.click(register);

        await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({
            email: 'marie@example.com', password: 'motdepasse123', referrerCode: 'awa237', country: 'BJ',
            consents: { privacy: true, dataTransfer: true },
        })));
    });

    it('drops passwords an older build left in the saved draft', () => {
        localStorage.setItem('signupFormData', JSON.stringify({ nom: 'Old', email: 'old@example.com', password: 'secret123', confirmPassword: 'secret123', whatsapp: '+237699123456', pays: 'Cameroun' }));
        renderPage(<Signup />, '/signup/formulaire');
        expect(screen.getByDisplayValue('old@example.com')).toBeInTheDocument();
        expect(localStorage.getItem('signupFormData')).not.toContain('secret123');
        expect(screen.getByPlaceholderText('Mot de passe')).toHaveValue('');
    });
});

// Rufus (2026-11-13): an advertiser launches a campaign without buying the SBC pack.
describe('sign-up form for an advertiser (/signup/formulaire?annonceur=1)', () => {
    it('lets the parrain be empty and sends signupIntent', async () => {
        aff.affiliationCode = null;
        renderPage(<Signup />, '/signup/formulaire?annonceur=1');
        expect(screen.getByRole('heading', { name: 'Créer un compte annonceur' })).toBeInTheDocument();
        await fillForm('Cameroun');
        expect(screen.getByText(/Code parrain \(facultatif\)/)).toBeInTheDocument();
        const register = screen.getByRole('button', { name: "S'inscrire" });
        await waitFor(() => expect(register).toBeEnabled());
        await user.click(register);
        await waitFor(() => expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({
            email: 'marie@example.com', signupIntent: 'annonceur',
        })));
        expect(auth.register.mock.calls[0][0].referrerCode).toBeUndefined();
    });

    it('still refuses an empty parrain on the normal form', async () => {
        aff.affiliationCode = null;
        renderPage(<Signup />, '/signup/formulaire');
        await fillForm('Cameroun');
        const register = screen.getByRole('button', { name: "S'inscrire" });
        await waitFor(() => expect(register).toBeEnabled());
        await user.click(register);
        expect(await screen.findByText('Code parrain requis.')).toBeInTheDocument();
        expect(auth.register).not.toHaveBeenCalled();
    });

    it('member sign-up signed in at once (email verified after payment): home, not the code page', async () => {
        auth.register.mockResolvedValue({ userId: 'u1', signedIn: true });
        renderPage(
            <Routes>
                <Route path="/signup/formulaire" element={<Signup />} />
                <Route path="/" element={<p>Accueil</p>} />
                <Route path="/otp" element={<p>Page du code</p>} />
            </Routes>,
            '/signup/formulaire',
        );
        await fillForm('Cameroun');
        const register = screen.getByRole('button', { name: "S'inscrire" });
        await waitFor(() => expect(register).toBeEnabled());
        await user.click(register);
        expect(await screen.findByText('Accueil')).toBeInTheDocument();
        expect(screen.queryByText('Page du code')).toBeNull();
    });

    it('a sign-up that still needs the code (annonceur, or the switch back) goes to the code page', async () => {
        renderPage(
            <Routes>
                <Route path="/signup/formulaire" element={<Signup />} />
                <Route path="/" element={<p>Accueil</p>} />
                <Route path="/otp" element={<p>Page du code</p>} />
            </Routes>,
            '/signup/formulaire',
        );
        await fillForm('Cameroun');
        const register = screen.getByRole('button', { name: "S'inscrire" });
        await waitFor(() => expect(register).toBeEnabled());
        await user.click(register);
        expect(await screen.findByText('Page du code')).toBeInTheDocument();
    });
});
