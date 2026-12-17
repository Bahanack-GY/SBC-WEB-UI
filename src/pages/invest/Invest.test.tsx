import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { ok, fail, renderPage } from '../../test/api';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), generatePaymentUrl: vi.fn((s: string) => `https://pay/${s}`), getAuthenticatorStatus: vi.fn() }));
vi.mock('../../services/SBCApiService', () => ({ sbcApiService: api }));
const auth = vi.hoisted(() => ({ refreshUser: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => auth }));
const nav = vi.hoisted(() => ({ redirectTo: vi.fn() }));
vi.mock('../../utils/redirect', () => nav);

// jsdom has none, and recharts needs one.
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

import { soldLine } from '../../components/invest/format';
import InvestHome from './InvestHome';
import InvestAccount from './InvestAccount';
import InvestPortfolio from './InvestPortfolio';
import InvestStatement from './InvestStatement';
import InvestMarket from './InvestMarket';

const refuse = (status: number, code: string, message: string) => ({ ...fail(status, message), body: { success: false, message, code } });
const lost = { ...fail(-1, 'Network error: Please check your connection and try again.') };

const summary = { wallet: 12_000, mainBalance: 9_000, totals: { parts: 5, accounts: 1, invested: 10_000, received: 450 }, open: { sales: true, transfers: true, resale: true }, minTransfer: 100 };
const account = {
  _id: 'a1', name: 'Compte Douala', description: 'Un compte.', status: 'selling', totalParts: 100, unitPrice: 2000, soldParts: 40, availableParts: 55,
  maxPartsPerMember: 10, maxPartsPerPurchase: 5, sbcCutPct: 20, durationMonths: 12, allowedCountries: [], infoSheetVersion: 3, openedAt: '2026-12-01T00:00:00Z', endsAt: '2027-12-01T00:00:00Z',
};
const page = {
  salesOpen: true, account: { ...account, infoSheet: { version: 3, text: 'Texte de la fiche.', updatedAt: '2026-12-01T00:00:00Z' } },
  history: [{ from: '2026-12-01T00:00:00Z', to: '2026-12-10T00:00:00Z', perPart: 12.5, commissions: 1600 }],
  mine: { parts: 5, reservedParts: 0, listedParts: 0, received: 450, canStillBuy: 5 },
};
const purchase = { _id: 'p1', accountId: 'a1', accountName: 'Compte Douala', parts: 2, unitPrice: 2000, amount: 4000, method: 'balance', status: 'paid', reservedUntil: null, paymentSessionId: null, createdAt: '2026-12-10T10:00:00Z', settledAt: null };

let routes: Record<string, unknown>;
beforeEach(() => {
  vi.clearAllMocks();
  routes = {
    '/invest/me/summary': summary, '/invest/accounts': { salesOpen: true, holder: true, accounts: [account] }, '/invest/accounts/a1': page,
    '/invest/me/holdings': [{ accountId: 'a1', accountName: 'Compte Douala', status: 'selling', parts: 5, reservedParts: 0, listedParts: 0, sharePct: 5, invested: 10_000, received: 450, firstPaidAt: null, endsAt: null }],
    '/invest/me/purchases': { purchases: [{ ...purchase, status: 'pending', method: 'mobile_money', paymentSessionId: 's1', reservedUntil: '2026-12-10T10:30:00Z' }], next: null },
  };
  api.get.mockImplementation(async (path: string) => (path in routes ? ok(routes[path]) : fail(404, 'Introuvable.')));
});

const openBuy = async (user: ReturnType<typeof userEvent.setup>) => {
  renderPage(<Routes><Route path="/invest/comptes/:id" element={<InvestAccount />} /></Routes>, '/invest/comptes/a1');
  await user.click(await screen.findByRole('button', { name: 'Acheter des parts' }));
  return screen.findByRole('dialog');
};

describe('SBC Invest, the member app', () => {
  it('a member without the authenticator app is offered its setup at once, not a code to type', async () => {
    api.getAuthenticatorStatus.mockResolvedValue(ok({ enabled: false }));
    const user = userEvent.setup();
    const dialog = await openBuy(user);
    await user.click(await within(dialog).findByRole('radio', { name: /Mon solde SBC/ }));
    expect(await within(dialog).findByRole('button', { name: 'Configurer maintenant' })).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/Code de l’application/)).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('an account closed early: says so, and what was given back', async () => {
    const closed = (closeRefund: unknown) => ({ ...page, account: { ...page.account, status: 'closed', availableParts: 0, endsAt: '2026-12-15T12:00:00Z', endedEarly: true }, mine: { ...page.mine, canStillBuy: 0, closeRefund } });
    const show = () => renderPage(<Routes><Route path="/invest/comptes/:id" element={<InvestAccount />} /></Routes>, '/invest/comptes/a1');
    routes['/invest/accounts/a1'] = closed({ status: 'paid', amount: 9550, paidAt: '2026-12-15T13:00:00Z' });
    const first = show();
    expect(await screen.findByText(/fermé ce compte avant la fin prévue le 15 déc\. 2026/)).toBeInTheDocument();
    expect(screen.getByText(/9\s550 F/)).toBeInTheDocument();
    expect(screen.getByText(/L’argent est sur votre solde SBC depuis le 15 déc\. 2026/)).toBeInTheDocument();
    expect(screen.getByText('12 mois prévus')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acheter des parts' })).not.toBeInTheDocument();
    first.unmount();
    routes['/invest/accounts/a1'] = closed({ status: 'waiting', amount: null, paidAt: null });
    show();
    expect(await screen.findByText('En cours')).toBeInTheDocument();
    expect(screen.getByText(/Il arrivera sur votre solde SBC/)).toBeInTheDocument();
  });

  it('home: figures, accounts and the warning that revenue is not guaranteed', async () => {
    renderPage(<InvestHome />);
    expect(await screen.findByTestId('invest-wallet')).toHaveTextContent(/12\s000 F/);
    expect(await screen.findByRole('link', { name: /Compte Douala/ })).toHaveAttribute('href', '/invest/comptes/a1');
    expect(screen.getByText(/ne sont pas garantis/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Revente' })).toBeInTheDocument();
  });

  it('home: sales closed and resale closed', async () => {
    routes['/invest/accounts'] = { salesOpen: false, accounts: [account] };
    routes['/invest/me/summary'] = { ...summary, open: { sales: false, transfers: true, resale: false } };
    renderPage(<InvestHome />);
    expect(await screen.findByText(/achats ne sont pas ouverts/)).toBeInTheDocument();
    await screen.findByTestId('invest-wallet');
    expect(screen.queryByRole('link', { name: 'Revente' })).not.toBeInTheDocument();
  });

  it('Mobile Money: the sheet must be accepted, then the payment page opens', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue(ok({ purchase: { ...purchase, status: 'pending', method: 'mobile_money' }, sessionId: 's1' }));
    const dialog = await openBuy(user);
    expect(within(dialog).getByRole('button', { name: /Payer/ })).toBeDisabled();
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: 'Une part de plus' }));
    await user.click(within(dialog).getByRole('button', { name: /Payer 4\s000 F/ }));
    await waitFor(() => expect(nav.redirectTo).toHaveBeenCalledWith('https://pay/s1'));
    const [path, { body }] = api.post.mock.calls[0];
    expect(path).toBe('/invest/accounts/a1/purchases');
    expect(body).toMatchObject({ parts: 2, method: 'mobile_money', infoSheetVersion: 3 });
    expect(body.authCode).toBeUndefined();
    expect(body.idempotencyKey).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });

  it('SBC balance: needs the code, keeps the same key when the answer was lost, a new one after a refusal', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValueOnce(lost).mockResolvedValueOnce(refuse(400, 'AUTH_CODE_INVALID', 'Code incorrect.')).mockResolvedValueOnce(ok({ purchase, sessionId: null }));
    const dialog = await openBuy(user);
    await user.click(within(dialog).getByRole('radio', { name: /Mon solde SBC/ }));
    await user.click(within(dialog).getByRole('checkbox'));
    const pay = () => within(dialog).getByRole('button', { name: /^Payer/ });
    expect(pay()).toBeDisabled();
    await user.type(within(dialog).getByLabelText(/Code de l’application/), '123456');
    await user.click(pay());
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Pas de réponse du serveur');
    await user.click(pay());
    expect(await within(dialog).findByText('Code incorrect.')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Code de l’application/), '654321');
    await user.click(pay());
    expect(await screen.findByText(/à vous/)).toBeInTheDocument();
    const keys = api.post.mock.calls.map((c) => c[1].body.idempotencyKey);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('not enough money, and no authenticator app', async () => {
    const user = userEvent.setup();
    const dialog = await openBuy(user);
    await user.click(within(dialog).getByRole('radio', { name: /Mon solde SBC/ }));
    for (let i = 0; i < 4; i++) await user.click(within(dialog).getByRole('button', { name: 'Une part de plus' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/Il vous manque 1\s000 F/);
    await user.click(within(dialog).getByRole('button', { name: 'Une part de moins' }));
    await user.click(within(dialog).getByRole('checkbox'));
    await user.type(within(dialog).getByLabelText(/Code de l’application/), '123456');
    api.post.mockResolvedValue(refuse(403, 'AUTHENTICATOR_REQUIRED', 'Configurez l’application.'));
    await user.click(within(dialog).getByRole('button', { name: /^Payer/ }));
    expect(await within(dialog).findByRole('button', { name: 'Configurer maintenant' })).toBeInTheDocument();
  });

  it('says why buying is not possible', async () => {
    routes['/invest/accounts/a1'] = { ...page, mine: { ...page.mine, canStillBuy: 0 } };
    renderPage(<Routes><Route path="/invest/comptes/:id" element={<InvestAccount />} /></Routes>, '/invest/comptes/a1');
    expect(await screen.findByText(/maximum de parts autorisé/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acheter des parts' })).not.toBeInTheDocument();
  });

  it('transfer to the SBC balance: minimum, then the new balance', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue(ok({ amount: 5000, wallet: 7000, mainBalance: 14_000 }));
    renderPage(<InvestPortfolio />, '/invest/portefeuille');
    await user.click(await screen.findByRole('button', { name: 'Transférer vers mon solde SBC' }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText('Montant (F)');
    await user.type(input, '50');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Montant minimum');
    await user.clear(input);
    await user.type(input, '5000');
    await user.click(within(dialog).getByRole('button', { name: /Transférer 5\s000 F/ }));
    expect(await within(dialog).findByText(/maintenant de 14\s000 F/)).toBeInTheDocument();
    expect(auth.refreshUser).toHaveBeenCalled();
  });

  it('a waiting purchase can be paid or cancelled, after a question', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue(ok({ ...purchase, status: 'cancelled' }));
    renderPage(<InvestPortfolio />, '/invest/portefeuille?onglet=achats');
    await user.click(await screen.findByRole('button', { name: 'Continuer le paiement' }));
    expect(nav.redirectTo).toHaveBeenCalledWith('https://pay/s1');
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(api.post).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Oui, annuler' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/invest/me/purchases/p1/cancel', { body: {} }));
  });

  it('statement: from the commissions to the member’s share', async () => {
    routes['/invest/me/statements/s1'] = {
      _id: 's1', accountId: 'a1', accountName: 'Compte Douala', kind: 'monthly', monthKey: '2026-12', from: '2026-12-01T00:00:00Z', to: '2026-12-31T00:00:00Z', paidAt: null,
      mine: { parts: 5, amount: 62, carriedIn: 0, carriedOut: 0.5 },
      account: { commissions: 1600, commissionCount: 2, reversals: 0, net: 1600, sbcCutPct: 20, sbcCut: 320, totalParts: 100, perPart: 12.5, filleuls: { signups: 3, activated: 1 } },
    };
    renderPage(<Routes><Route path="/invest/releves/:id" element={<InvestStatement />} /></Routes>, '/invest/releves/s1');
    expect(await screen.findByText(/Décembre 2026/)).toBeInTheDocument();
    expect(screen.getByText('12,5 F')).toBeInTheDocument();
    expect(screen.getByText('3 inscrits, 1 activé')).toBeInTheDocument();
  });

  it('resale: buying from a member, and selling with the fee shown', async () => {
    const user = userEvent.setup();
    const listing = { _id: 'l1', accountId: 'a1', accountName: 'Compte Douala', unitPrice: 2000, parts: 3, available: 3, pricePerPart: 2500, status: 'open', mine: false, closedReason: null, createdAt: '2026-12-10T00:00:00Z' };
    routes['/invest/market'] = { open: true, listings: [listing], page: 1, next: null };
    routes['/invest/me/listings'] = { open: true, feePct: 2, holdDays: 90, listings: [], sellable: [{ accountId: 'a1', accountName: 'Compte Douala', unitPrice: 2000, parts: 5, listed: 0, sellable: 5, nextAt: null, price: { min: 200, max: 6000 } }] };
    routes['/invest/me/trades'] = [];
    api.post.mockResolvedValueOnce(ok({ _id: 't1', parts: 1, status: 'completed', side: 'buy' }));
    renderPage(<InvestMarket />, '/invest/revente');
    await user.click(await screen.findByRole('button', { name: 'Acheter' }));
    let dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.type(within(dialog).getByLabelText(/Code de l’application/), '123456');
    await user.click(within(dialog).getByRole('button', { name: /Payer 2\s500 F/ }));
    expect(await within(dialog).findByText('1 part à vous')).toBeInTheDocument();
    expect(api.post.mock.calls[0][1].body).toMatchObject({ parts: 1, pricePerPart: 2500, infoSheetVersion: 3, authCode: '123456' });
    await user.click(within(dialog).getAllByRole('button', { name: 'Fermer' }).at(-1)!);

    await user.click(screen.getByRole('tab', { name: 'Vendre' }));
    await user.click(await screen.findByRole('button', { name: 'Revendre' }));
    dialog = await screen.findByRole('dialog', { name: /Revendre/ });
    const price = within(dialog).getByLabelText('Prix par part (F)');
    await user.clear(price);
    await user.type(price, '9000');
    await user.type(within(dialog).getByLabelText(/Code de l’application/), '123456');
    expect(within(dialog).getByRole('button', { name: /Mettre 1 part en vente/ })).toBeDisabled();
    await user.clear(price);
    await user.type(price, '3000');
    expect(within(dialog).getByText(/2\s940 F/)).toBeInTheDocument();
    api.post.mockResolvedValueOnce(ok({ ...listing, mine: true }));
    await user.click(within(dialog).getByRole('button', { name: /Mettre 1 part en vente/ }));
    await waitFor(() => expect(api.post).toHaveBeenLastCalledWith('/invest/me/listings', { body: expect.objectContaining({ accountId: 'a1', parts: 1, pricePerPart: 3000 }) }));
  });

  const revenue = (o: object = {}) => ({
    period: '3m', step: 'week', from: '2026-09-17T00:00:00Z', to: '2026-12-16T00:00:00Z', total: 450.4, previous: 300, waiting: 62.7,
    points: [{ at: '2026-12-01T00:00:00Z', amount: 300, total: 300 }, { at: '2026-12-08T00:00:00Z', amount: 150.4, total: 450.4 }], ...o,
  });

  it('revenue graph: whole francs, the change, what waits for the next sharing, and the period picked', async () => {
    const user = userEvent.setup();
    routes['/invest/me/revenue'] = revenue();
    renderPage(<InvestHome />);
    const card = (await screen.findByRole('heading', { name: 'Mes revenus' })).closest('section')!;
    expect(await within(card).findByTestId('revenue-total')).toHaveTextContent(/^450 F$/);
    expect(within(card).getByText(/50 %/)).toBeInTheDocument();
    expect(within(card).getByText(/attendent le prochain partage/)).toHaveTextContent(/Environ 62 F/);
    expect(api.get).toHaveBeenCalledWith('/invest/me/revenue', expect.objectContaining({ queryParameters: { period: '3m', accountId: undefined } }));
    routes['/invest/me/revenue'] = revenue({ period: '1m', step: 'day', total: 0, previous: null, waiting: 0, points: [{ at: '2026-12-16T00:00:00Z', amount: 0, total: 0 }] });
    await user.click(within(card).getByRole('button', { name: '30 derniers jours' }));
    expect(await within(card).findByText('Aucun revenu sur cette période.')).toBeInTheDocument();
    expect(within(card).queryByText(/attendent le prochain partage/)).not.toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/invest/me/revenue', expect.objectContaining({ queryParameters: { period: '1m', accountId: undefined } }));
  });

  it('account graph: the holder’s parts, or one part; a newcomer sees one part and the rule on late purchases', async () => {
    const user = userEvent.setup();
    const show = () => renderPage(<Routes><Route path="/invest/comptes/:id" element={<InvestAccount />} /></Routes>, '/invest/comptes/a1');
    routes['/invest/me/revenue'] = revenue();
    routes['/invest/accounts/a1/revenue'] = revenue({ total: 90.08 });
    const first = show();
    expect(await screen.findByTestId('revenue-total')).toHaveTextContent(/^450 F$/);
    await user.click(screen.getByRole('button', { name: 'Une part' }));
    await waitFor(() => expect(screen.getByTestId('revenue-total')).toHaveTextContent(/^90,08 F$/));
    first.unmount();
    routes['/invest/accounts/a1'] = { ...page, mine: { ...page.mine, parts: 0, received: 0 } };
    show();
    expect(await screen.findByRole('heading', { name: 'Revenus d’une part' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mes parts' })).not.toBeInTheDocument();
    expect(screen.getByText(/rapportent à partir de votre achat/)).toBeInTheDocument();
  });

  it('home of a member without parts: how it works, no empty graph', async () => {
    routes['/invest/me/summary'] = { ...summary, wallet: 0, totals: { parts: 0, accounts: 0, invested: 0, received: 0 } };
    renderPage(<InvestHome />);
    expect(await screen.findByRole('heading', { name: 'Comment ça marche ?' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mes revenus' })).not.toBeInTheDocument();
  });

  it('« Transférer » on the home opens the transfer at once', async () => {
    renderPage(<InvestPortfolio />, '/invest/portefeuille?action=transfert');
    expect(await screen.findByRole('dialog', { name: /Transférer vers mon solde SBC/ })).toBeInTheDocument();
  });

  it('parts held while members pay are said apart: the figures add up to the total', async () => {
    const line = (o: object) => soldLine({ status: 'selling', totalParts: 2000, soldParts: 17, availableParts: 1951, ...o } as never).replace(/\s/g, ' ');
    expect(line({})).toBe('17 parts vendues sur 2 000 · 32 en cours d’achat · 1 951 disponibles');
    expect(line({ availableParts: 1983 })).toBe('17 parts vendues sur 2 000 · 1 983 disponibles');
    expect(line({ soldParts: 1990, availableParts: 0 })).toBe('1 990 parts vendues sur 2 000 · 10 en cours d’achat · plus de part disponible');
    expect(line({ status: 'active' })).toBe('17 parts vendues sur 2 000');
    renderPage(<InvestHome />);
    expect(await screen.findByText(/40 parts vendues sur 100 · 5 en cours d’achat · 55 disponibles/)).toBeInTheDocument();
  });
});
