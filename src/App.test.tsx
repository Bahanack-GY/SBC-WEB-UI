import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { fail, ok } from './test/api';

/**
 * The route tiers of the real App: which pages need a login, which need a pack.
 * Advertisers need no pack (Rufus, 2026-11-13); the hub and the diffuseur pages
 * still do.
 */

const api = vi.hoisted(() => {
    const known: Record<string, ReturnType<typeof vi.fn>> = {
        get: vi.fn(),
        getCurrentSubscription: vi.fn(),
        getAdsLaunchState: vi.fn(),
        getMyAdsCampaigns: vi.fn(),
        getMyDiffuseurProfile: vi.fn(),
        supportTicket: vi.fn(),
    };
    // Every other call the rendered pages make answers an empty success.
    const fallback = new Map<string, ReturnType<typeof vi.fn>>();
    return new Proxy(known, {
        get(target, prop: string) {
            if (prop in target) return target[prop];
            if (!fallback.has(prop)) {
                fallback.set(prop, vi.fn(async () => ({ statusCode: 200, isSuccessByStatusCode: true, body: { success: true, data: null } })));
            }
            return fallback.get(prop);
        },
    });
});
vi.mock('./services/SBCApiService', () => ({ sbcApiService: api }));

const auth = vi.hoisted(() => ({
    user: null as Record<string, unknown> | null,
    isAuthenticated: true,
    loading: false,
    logout: vi.fn(),
    refreshUser: vi.fn(),
}));
const passthrough = vi.hoisted(() => ({ children }: { children: ReactNode }) => children);
vi.mock('./contexts/AuthContext', () => ({ AuthProvider: passthrough, useAuth: () => auth }));
vi.mock('./contexts/SocketContext', async (importOriginal) => ({
    ...(await importOriginal<typeof import('./contexts/SocketContext')>()),
    SocketProvider: passthrough,
}));
vi.mock('./contexts/RelanceContext', async (importOriginal) => ({
    ...(await importOriginal<typeof import('./contexts/RelanceContext')>()),
    RelanceProvider: passthrough,
}));
vi.mock('./components/common/TourProvider', async (importOriginal) => ({
    ...(await importOriginal<typeof import('./components/common/TourProvider')>()),
    TourProvider: passthrough,
}));
vi.mock('./components/common/Header', () => ({ default: () => <header>En-tête membre</header> }));
vi.mock('./components/common/NavigationBar', () => ({ default: () => null }));
vi.mock('./components/privacy/PrivacyNotices', () => ({ default: () => null }));
vi.mock('./components/common/TourButton', () => ({ default: () => null }));

import App from './App';
import { _resetBanReports, reportAccountBanned } from './components/security/accountBanned';

/** Starts like the real app: loading first, then the account and the end of the loading. */
function renderApp(route: string) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const tree = () => (
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[route]}><App /></MemoryRouter>
        </QueryClientProvider>
    );
    auth.loading = true;
    const view = render(tree());
    auth.loading = false;
    view.rerender(tree());
    return view;
}

const annonceur = { _id: 'u1', name: 'Awa Pub', balance: 0, signupIntent: 'annonceur' };
const member = { _id: 'u2', name: 'Paul Membre', balance: 0 };
const noPack = () => api.getCurrentSubscription.mockResolvedValue(ok(null));
const withPack = () => api.getCurrentSubscription.mockResolvedValue(ok({ status: 'active' }));

beforeEach(() => {
    localStorage.clear();
    auth.isAuthenticated = true;
    auth.user = annonceur;
    api.get.mockResolvedValue(ok(null));
    noPack();
    api.getAdsLaunchState.mockResolvedValue(ok({ launched: true, launchAt: null }));
    api.getMyAdsCampaigns.mockResolvedValue({ ...ok([]), body: { success: true, data: [], pagination: { total: 0 } } });
    api.getMyDiffuseurProfile.mockResolvedValue(fail(404, 'Not found'));
});

describe('a page opened directly', () => {
    it('keeps its first queries when the account and the end of the loading arrive in one render', async () => {
        auth.user = null;
        auth.loading = true;
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const tree = () => (
            <QueryClientProvider client={client}>
                <MemoryRouter initialEntries={['/invest']}><App /></MemoryRouter>
            </QueryClientProvider>
        );
        api.get.mockImplementation(async (path: string) => (path === '/invest/accounts'
            ? ok({ salesOpen: true, holder: false, accounts: [] })
            : ok({ wallet: 4200, mainBalance: 0, totals: { parts: 0, accounts: 0, invested: 0, received: 0 }, open: { sales: true, transfers: true, resale: false }, minTransfer: 100 })));
        const view = render(tree());
        auth.user = member;
        auth.loading = false;
        view.rerender(tree());
        expect(await screen.findByTestId('invest-wallet')).toHaveTextContent(/4.200/);
    });
});

describe('advertiser pages without a pack', () => {
    it('opens the advertiser space, with « Se déconnecter » and without the member header', async () => {
        renderApp('/ads-network/annonceur');
        expect(await screen.findByRole('heading', { name: 'Espace annonceur' })).toBeInTheDocument();
        expect(await screen.findByRole('button', { name: /Se déconnecter/ })).toBeInTheDocument();
        expect(screen.queryByText('En-tête membre')).not.toBeInTheDocument();
    });

    it('opens the new campaign form', async () => {
        renderApp('/ads-network/annonceur/nouvelle-campagne');
        expect(await screen.findByRole('heading', { name: 'Nouvelle annonce' })).toBeInTheDocument();
    });

    it('opens the onboarding', async () => {
        renderApp('/ads-network/annonceur/onboarding');
        expect(await screen.findByRole('heading', { name: 'Devenir annonceur' })).toBeInTheDocument();
    });

    it('opens them for a member without a pack too (from the packs page)', async () => {
        auth.user = member;
        renderApp('/ads-network/annonceur');
        expect(await screen.findByRole('heading', { name: 'Espace annonceur' })).toBeInTheDocument();
    });

    it('sends an advertiser who opens the app (/) to the advertiser space', async () => {
        renderApp('/');
        expect(await screen.findByRole('heading', { name: 'Espace annonceur' })).toBeInTheDocument();
    });

    it('keeps the hub and the diffuseur pages for members: an advertiser lands in the advertiser space', async () => {
        renderApp('/ads-network/diffuseur');
        expect(await screen.findByRole('heading', { name: 'Espace annonceur' })).toBeInTheDocument();
        expect(api.getMyDiffuseurProfile).not.toHaveBeenCalled();
    });

    it('keeps the hub paywalled for a member without a pack: the packs page', async () => {
        auth.user = member;
        renderApp('/ads-network');
        expect(await screen.findByRole('heading', { name: 'Abonnement' })).toBeInTheDocument();
    });
});

describe('advertiser pages for a paying member', () => {
    it('look as before: the member header and the back button, no extra « Se déconnecter »', async () => {
        auth.user = member;
        withPack();
        renderApp('/ads-network/annonceur');
        expect(await screen.findByRole('heading', { name: 'Espace annonceur' })).toBeInTheDocument();
        expect(screen.getByText('En-tête membre')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Se déconnecter/ })).not.toBeInTheDocument();
    });
});

describe('« Aide » (SBC Support)', () => {
    it('opens for a member without a pack, without the member header or the floating logout', async () => {
        auth.user = member;
        renderApp('/aide');
        expect(await screen.findByRole('heading', { name: 'Aide' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Mon compte n’est pas activé/ })).toHaveAttribute('href', '/aide/activation');
        // Once the subscription answer is in.
        await waitFor(() => expect(screen.queryByText('En-tête membre')).not.toBeInTheDocument());
        expect(screen.queryByRole('button', { name: /Se déconnecter/ })).not.toBeInTheDocument();
    });

    it('opens the activation check without a pack', async () => {
        auth.user = member;
        renderApp('/aide/activation');
        expect(await screen.findByRole('heading', { name: 'Activation de mon compte' })).toBeInTheDocument();
    });

    it('opens a request from its notification link', async () => {
        auth.user = member;
        api.supportTicket.mockResolvedValue(ok({ _id: 'abc123', subject: 'Retrait bloqué', status: 'en_attente_membre', number: 'SUP-000123', messages: [{ _id: 'm1', author: { type: 'agent', name: 'Awa (SBC)' }, body: 'Pouvez-vous envoyer la capture ?', createdAt: '2026-11-17T09:00:00Z' }] }));
        renderApp('/aide/demandes/abc123');
        expect(await screen.findByRole('heading', { name: 'Retrait bloqué' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 1, name: 'Support SBC' })).toBeInTheDocument();
        expect(screen.getByText('SUP-000123 · Votre réponse est attendue')).toBeInTheDocument();
        expect(screen.getByText(/Awa \(SBC\)/)).toBeInTheDocument();
    });

    it('« Signaler un problème » opens without a login, for people who cannot sign in', async () => {
        auth.isAuthenticated = false;
        auth.user = null;
        renderApp('/signaler-un-probleme');
        expect(await screen.findByRole('heading', { name: 'Signaler un problème' })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'Vos coordonnées' })).toBeInTheDocument();
        expect(screen.queryByText('En-tête membre')).toBeNull();
    });

    it('still needs a login', async () => {
        auth.isAuthenticated = false;
        auth.user = null;
        renderApp('/aide');
        expect(screen.queryByRole('heading', { name: 'Aide' })).not.toBeInTheDocument();
    });

    it('keeps the member header for a member with a pack', async () => {
        auth.user = member;
        withPack();
        renderApp('/aide');
        expect(await screen.findByRole('heading', { name: 'Aide' })).toBeInTheDocument();
        expect(screen.getByText('En-tête membre')).toBeInTheDocument();
    });

    it('a request’s conversation takes the whole screen, like a chat (no member header)', async () => {
        auth.user = member;
        withPack();
        api.supportTicket.mockResolvedValue(ok({ _id: 'abc123', subject: 'Retrait bloqué', status: 'ouvert', number: 'SUP-000123', messages: [] }));
        renderApp('/aide/demandes/abc123');
        expect(await screen.findByRole('heading', { level: 1, name: 'Support SBC' })).toBeInTheDocument();
        expect(await screen.findByRole('textbox', { name: 'Message' })).toBeInTheDocument();
        expect(screen.queryByText('En-tête membre')).toBeNull();
    });
});

describe('suspended account (403 ACCOUNT_BANNED anywhere)', () => {
    it('leaves the member page for /compte-suspendu, without the member header, with the server’s message', async () => {
        _resetBanReports();
        auth.user = member;
        withPack();
        renderApp('/aide');
        expect(await screen.findByRole('heading', { name: 'Aide' })).toBeInTheDocument();
        act(() => reportAccountBanned('Compte suspendu par la sécurité.'));
        expect(await screen.findByRole('heading', { name: 'Compte suspendu' })).toBeInTheDocument();
        expect(screen.getByText('Compte suspendu par la sécurité.')).toBeInTheDocument();
        expect(screen.queryByText('En-tête membre')).toBeNull();
    });

    it('opens directly while signed out (public page)', async () => {
        auth.isAuthenticated = false;
        auth.user = null;
        renderApp('/compte-suspendu');
        expect(await screen.findByRole('heading', { name: 'Compte suspendu' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Retour à la connexion' })).toBeInTheDocument();
    });
});

describe('« SBC Impact » (Impact Challenge phase 5)', () => {
    it('opens without an account, with no member header', async () => {
        auth.isAuthenticated = false;
        auth.user = null;
        renderApp('/impact');
        expect(await screen.findByRole('heading', { name: 'Les entrepreneurs SBC Impact' })).toBeInTheDocument();
        expect(screen.queryByText('En-tête membre')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Se déconnecter/ })).not.toBeInTheDocument();
    });

    it('keeps the member header for a paying member', async () => {
        auth.user = member;
        withPack();
        renderApp('/impact');
        expect(await screen.findByRole('heading', { name: 'Les entrepreneurs SBC Impact' })).toBeInTheDocument();
        expect(await screen.findByText('En-tête membre')).toBeInTheDocument();
    });
});
