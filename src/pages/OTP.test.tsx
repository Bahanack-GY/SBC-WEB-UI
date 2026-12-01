import { describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ok } from '../test/api';

const api = vi.hoisted(() => ({
  getAuthenticatorStatus: vi.fn(),
  verifyWithdrawal: vi.fn(),
}));
vi.mock('../services/SBCApiService', () => ({ sbcApiService: api }));
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { email: 'member@gmail.com' }, isAuthenticated: true, loading: false, verifyOtp: vi.fn() }),
}));

import OTP from './OTP';

const open = (state: Record<string, unknown> | null) => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[{ pathname: '/otp', state }]}>
      <Routes>
        <Route path="/otp" element={<OTP />} />
        <Route path="/connexion" element={<div>Page de connexion</div>} />
        <Route path="/transaction-confirmation" element={<div>Confirmation du retrait</div>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

const withdrawal = { withdrawalId: 'TX1', withdrawalAmount: 5000, withdrawalCurrency: 'XAF', flow: 'withdrawal' };

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.getAuthenticatorStatus.mockResolvedValue(ok({ enabled: true, backupCodesRemaining: 10 }));
  api.verifyWithdrawal.mockResolvedValue(ok({ status: 'processing' }));
});

describe('/otp for a withdrawal', () => {
  it('with the authenticator app: asks for the app code, never says a code was e-mailed', async () => {
    open(withdrawal); // e.g. from the Wallet form or the transaction history
    expect(await screen.findByText('Confirmer le retrait', { selector: 'div' })).toBeInTheDocument();
    expect(screen.getByLabelText('Code de l’application d’authentification')).toBeInTheDocument();
    expect(screen.queryByText(/a été envoyé/)).toBeNull();
    expect(screen.queryByText(/dossier spam/)).toBeNull();
    expect(screen.queryByText(/Renvoyer/)).toBeNull();

    await userEvent.type(screen.getByLabelText('Code de l’application d’authentification'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer le retrait' }));
    await waitFor(() => expect(api.verifyWithdrawal).toHaveBeenCalledWith({ transactionId: 'TX1', verificationCode: '123456' }));
    expect(await screen.findByText('Confirmation du retrait')).toBeInTheDocument();
  });

  it('told by the withdrawal answer (confirmWith): no status call needed', async () => {
    open({ ...withdrawal, confirmWith: 'authenticator' });
    expect(await screen.findByLabelText('Code de l’application d’authentification')).toBeInTheDocument();
    expect(api.getAuthenticatorStatus).not.toHaveBeenCalled();
  });

  it('without the app (e-mailed code mode): the usual code boxes', async () => {
    api.getAuthenticatorStatus.mockResolvedValue(ok({ enabled: false }));
    open(withdrawal);
    expect(await screen.findByText('Retrait - Code de vérification')).toBeInTheDocument();
    expect(screen.queryByLabelText('Code de l’application d’authentification')).toBeNull();
  });
});

describe('/otp after Android closed the browser (reloaded without its state)', () => {
  it('picks the waiting withdrawal back up and confirms it, then forgets it', async () => {
    open({ ...withdrawal, confirmWith: 'authenticator' }); // came from « Retirer »
    expect(await screen.findByLabelText('Code de l’application d’authentification')).toBeInTheDocument();
    cleanup(); // the member opens the authenticator app; the browser is closed

    open(null); // reloaded on /otp with no navigation state
    expect(await screen.findByLabelText('Code de l’application d’authentification')).toBeInTheDocument();
    expect(screen.queryByText('Page de connexion')).toBeNull();
    await userEvent.type(screen.getByLabelText('Code de l’application d’authentification'), '654321');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer le retrait' }));
    await waitFor(() => expect(api.verifyWithdrawal).toHaveBeenCalledWith({ transactionId: 'TX1', verificationCode: '654321' }));
    expect(await screen.findByText('Confirmation du retrait')).toBeInTheDocument();
    expect(localStorage.getItem('sbc.pendingWithdrawalCode')).toBeNull();
  });

  it('a withdrawal older than 10 minutes is not resumed (the server closed it)', async () => {
    localStorage.setItem('sbc.pendingWithdrawalCode', JSON.stringify({ withdrawalId: 'TX1', withdrawalAmount: 5000, withdrawalCurrency: 'XAF', savedAt: Date.now() - 11 * 60 * 1000 }));
    open(null);
    expect(await screen.findByText('Page de connexion')).toBeInTheDocument();
    expect(localStorage.getItem('sbc.pendingWithdrawalCode')).toBeNull();
  });
});

