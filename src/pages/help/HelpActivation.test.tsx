import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fail, ok, renderPage } from '../../test/api';

const api = vi.hoisted(() => ({
    supportActivationStatus: vi.fn(),
    supportActivationCheck: vi.fn(),
}));
vi.mock('../../services/SBCApiService', () => ({ sbcApiService: api }));

import HelpActivation from './HelpActivation';

const payin = { sessionId: 's1', gateway: 'feexpay', amount: 2070, currency: 'XAF', status: 'PENDING_PROVIDER', purpose: 'subscription', createdAt: '2026-11-16T10:00:00Z' };

beforeEach(() => {
    api.supportActivationStatus.mockReset();
    api.supportActivationCheck.mockReset();
    api.supportActivationStatus.mockResolvedValue(ok({ subscription: null, payins: [payin] }));
});

async function checkPayin() {
    const user = userEvent.setup();
    renderPage(<HelpActivation />, '/aide/activation');
    await user.click(await screen.findByRole('button', { name: /Vérifier le paiement 2\s070 FCFA/ }));
    return screen.findByRole('status');
}

describe('Activation check', () => {
    it('lists the recent payments in plain French', async () => {
        renderPage(<HelpActivation />, '/aide/activation');
        expect(await screen.findByText('2 070 FCFA')).toBeInTheDocument();
        expect(screen.getByText('En attente de confirmation')).toBeInTheDocument();
    });

    it('confirmé: says the account is being activated', async () => {
        api.supportActivationCheck.mockResolvedValue(ok({ result: 'confirmed' }));
        const status = await checkPayin();
        expect(status).toHaveTextContent('Paiement confirmé');
        expect(status).toHaveTextContent('votre compte s’active');
        expect(api.supportActivationCheck).toHaveBeenCalledWith({ sessionId: 's1' });
    });

    it('en attente: says we keep checking', async () => {
        api.supportActivationCheck.mockResolvedValue(ok({ result: 'pending' }));
        const status = await checkPayin();
        expect(status).toHaveTextContent('Paiement en attente');
        expect(status).toHaveTextContent('Nous continuons à vérifier');
    });

    it('introuvable: says a request was created and links to it', async () => {
        api.supportActivationCheck.mockResolvedValue(ok({ result: 'not_found', ticketId: 't9' }));
        const status = await checkPayin();
        expect(status).toHaveTextContent('Paiement introuvable');
        expect(screen.getByRole('link', { name: 'Voir ma demande' })).toHaveAttribute('href', '/aide/demandes/t9');
    });

    it('opérateur indisponible: an agent checks, the request is listed', async () => {
        api.supportActivationCheck.mockResolvedValue(ok({ result: 'provider_unavailable' }));
        const status = await checkPayin();
        expect(status).toHaveTextContent('Vérification impossible pour le moment');
        expect(screen.getByRole('link', { name: 'Voir ma demande' })).toHaveAttribute('href', '/aide/demandes');
    });

    it('non terminé: says no money could be taken, and opens a request only if the member says it was', async () => {
        api.supportActivationStatus.mockResolvedValue(ok({ subscription: null, payins: [{ ...payin, gateway: 'none', status: 'PENDING_USER_INPUT' }] }));
        api.supportActivationCheck
            .mockResolvedValueOnce(ok({ result: 'not_finished', ticketId: null, canReportDebit: true }))
            .mockResolvedValueOnce(ok({ result: 'not_finished', ticketId: 't7' }));
        const status = await checkPayin();
        expect(status).toHaveTextContent('Paiement non terminé');
        expect(status).toHaveTextContent('aucun argent n’a pu être prélevé');
        expect(status).not.toHaveTextContent('introuvable');
        expect(screen.queryByText(/none/)).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Payer mon pack' })).toHaveAttribute('href', '/abonnement');
        expect(screen.queryByRole('link', { name: 'Voir ma demande' })).not.toBeInTheDocument();

        await userEvent.setup().click(screen.getByRole('button', { name: 'De l’argent a quand même été débité' }));
        expect(api.supportActivationCheck).toHaveBeenLastCalledWith({ sessionId: 's1', moneyDebited: true });
        expect(await screen.findByText('Demande envoyée')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Voir ma demande' })).toHaveAttribute('href', '/aide/demandes/t7');
    });

    it('confirmé mais pas activé: says an agent finishes it and links the request', async () => {
        api.supportActivationCheck.mockResolvedValue(ok({ result: 'confirmed', needsAgent: true, ticketId: 't5' }));
        const status = await checkPayin();
        expect(status).toHaveTextContent('Paiement confirmé, activation à terminer');
        expect(status).toHaveTextContent('Un agent va terminer l’activation');
        expect(status).not.toHaveTextContent('votre compte s’active');
        expect(screen.queryByRole('link', { name: 'Aller à l’accueil' })).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Voir ma demande' })).toHaveAttribute('href', '/aide/demandes/t5');
    });

    it('échoué: offers to pay again', async () => {
        api.supportActivationCheck.mockResolvedValue(ok({ result: 'failed' }));
        const status = await checkPayin();
        expect(status).toHaveTextContent('Paiement échoué');
        expect(screen.getByRole('link', { name: 'Payer de nouveau' })).toHaveAttribute('href', '/abonnement');
    });

    it('checks a reference from the operator SMS, and refuses one too short', async () => {
        const user = userEvent.setup();
        api.supportActivationStatus.mockResolvedValue(ok({ payins: [] }));
        api.supportActivationCheck.mockResolvedValue(ok({ result: 'pending' }));
        renderPage(<HelpActivation />, '/aide/activation');
        const input = await screen.findByLabelText(/La référence/);
        await user.type(input, 'AB');
        await user.click(screen.getByRole('button', { name: 'Vérifier cette référence' }));
        expect(screen.getByRole('alert')).toHaveTextContent('Saisissez la référence complète');
        expect(api.supportActivationCheck).not.toHaveBeenCalled();

        await user.clear(input);
        await user.type(input, ' MP241117.1234 ');
        await user.click(screen.getByRole('button', { name: 'Vérifier cette référence' }));
        expect(await screen.findByRole('status')).toHaveTextContent('Paiement en attente');
        expect(api.supportActivationCheck).toHaveBeenCalledWith({ reference: 'MP241117.1234' });
    });

    it('a reference matching no SBC payment: says so, no request unless money was taken', async () => {
        const user = userEvent.setup();
        api.supportActivationStatus.mockResolvedValue(ok({ payins: [] }));
        api.supportActivationCheck
            .mockResolvedValueOnce(ok({ result: 'unknown_reference', ticketId: null, canReportDebit: true }))
            .mockResolvedValueOnce(ok({ result: 'unknown_reference', ticketId: 't8' }));
        renderPage(<HelpActivation />, '/aide/activation');
        await user.type(await screen.findByLabelText(/La référence/), '0612345678');
        await user.click(screen.getByRole('button', { name: 'Vérifier cette référence' }));
        const status = await screen.findByRole('status');
        expect(status).toHaveTextContent('Aucun paiement SBC avec cette référence');
        expect(status).not.toHaveTextContent('L’opérateur ne trouve pas');
        expect(screen.getByRole('link', { name: 'Payer mon pack' })).toHaveAttribute('href', '/abonnement');
        expect(screen.queryByRole('link', { name: 'Voir ma demande' })).not.toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'De l’argent a quand même été débité' }));
        expect(api.supportActivationCheck).toHaveBeenLastCalledWith({ reference: '0612345678', moneyDebited: true });
        expect(await screen.findByText('Demande envoyée')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Voir ma demande' })).toHaveAttribute('href', '/aide/demandes/t8');
    });

    it('explains the hourly limit politely', async () => {
        api.supportActivationCheck.mockResolvedValue(fail(429, 'Too many requests'));
        const user = userEvent.setup();
        renderPage(<HelpActivation />, '/aide/activation');
        await user.click(await screen.findByRole('button', { name: /Vérifier le paiement/ }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Patientez une heure');
    });

    it('says so when the account is already activated', async () => {
        api.supportActivationStatus.mockResolvedValue(ok({ subscription: { active: true }, payins: [] }));
        renderPage(<HelpActivation />, '/aide/activation');
        expect(await screen.findByText('Votre compte est activé')).toBeInTheDocument();
    });
});
