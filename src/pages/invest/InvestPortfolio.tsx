import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import TransferSheet from '../../components/invest/TransferSheet';
import { ACCOUNT_STATUS, day, METHOD, money, parts, PURCHASE_STATUS, refundLabel, statementTitle } from '../../components/invest/format';
import { Badge, card, Empty, ErrorNote, Failed, InvestPage, Line, Loading, MoreButton, softBtn } from '../../components/invest/ui';
import { dateTime } from '../../components/impact/stages';
import { useInvestHoldings, useInvestRefresh, useInvestSummary, useMovements, useMyPurchases, useStatements } from '../../hooks/useInvest';
import { useAuth } from '../../contexts/AuthContext';
import { investApi } from '../../services/investApi';
import { sbcApiService } from '../../services/SBCApiService';
import { redirectTo } from '../../utils/redirect';
import { cn } from '../../lib/utils';
import type { InvestPurchase } from '../../types/invest';

const TABS = [
  { key: 'parts', label: 'Parts' }, { key: 'releves', label: 'Relevés' }, { key: 'mouvements', label: 'Mouvements' }, { key: 'achats', label: 'Achats' },
] as const;
type Tab = (typeof TABS)[number]['key'];

function Holdings() {
  const q = useInvestHoldings();
  if (q.isLoading) return <Loading label="Chargement de vos parts" />;
  if (q.isError) return <Failed error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data!.length) return <Empty>Vous n’avez pas encore de part. <Link to="/invest" className="font-semibold text-primary">Voir les comptes</Link></Empty>;
  return (
    <ul className="flex flex-col gap-3">
      {q.data!.map((h) => (
        <li key={h.accountId}>
          <Link to={`/invest/comptes/${h.accountId}`} className={cn(card, 'block hover:border-primary')}>
            <div className="flex items-start justify-between gap-3 mb-1">
              <h3 className="font-bold text-ink min-w-0 break-words">{h.accountName ?? 'Compte SBC Invest'}</h3>
              {h.status && <Badge {...ACCOUNT_STATUS[h.status]} />}
            </div>
            <dl className="divide-y divide-border">
              <Line label="Parts" value={`${h.parts.toLocaleString('fr-FR')}${h.sharePct !== null && h.parts ? ` (${h.sharePct.toLocaleString('fr-FR')} % du compte)` : ''}`} strong />
              {h.reservedParts > 0 && <Line label="En attente de paiement" value={parts(h.reservedParts)} />}
              {h.listedParts > 0 && <Line label="En revente" value={parts(h.listedParts)} />}
              <Line label="Investi" value={money(h.invested)} />
              <Line label="Revenus reçus" value={money(h.received)} />
              {h.closeRefund && <Line label="Remboursement" value={refundLabel(h.closeRefund)} />}
              {h.endsAt && <Line label="Fin du compte" value={day(h.endsAt)} />}
            </dl>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Statements() {
  const q = useStatements(true);
  if (q.isLoading) return <Loading label="Chargement de vos relevés" />;
  if (q.isError) return <Failed error={q.error} onRetry={() => q.refetch()} />;
  const rows = q.data!.pages.flatMap((p) => p.statements);
  if (!rows.length) return <Empty>Vos relevés apparaîtront ici après le premier partage de revenus.</Empty>;
  return (
    <div className="flex flex-col gap-3">
      <ul className={cn(card, 'divide-y divide-border py-1')}>
        {rows.map((s) => (
          <li key={s._id}>
            <Link to={`/invest/releves/${s._id}`} className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">{statementTitle(s)}</span>
                <span className="block text-xs text-ink-3 truncate">{s.accountName} · {parts(s.parts)}</span>
              </span>
              <span className="text-sm font-bold text-ink tabular-nums">{money(s.amount)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <MoreButton q={q} />
    </div>
  );
}

function Movements() {
  const q = useMovements(true);
  if (q.isLoading) return <Loading label="Chargement des mouvements" />;
  if (q.isError) return <Failed error={q.error} onRetry={() => q.refetch()} />;
  const rows = q.data!.pages.flatMap((p) => p.movements);
  if (!rows.length) return <Empty>Aucun mouvement dans votre portefeuille Invest.</Empty>;
  return (
    <div className="flex flex-col gap-3">
      <ul className={cn(card, 'divide-y divide-border py-1')}>
        {rows.map((m) => (
          <li key={m._id} className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">{m.label}</span>
              <span className="block text-xs text-ink-3">{dateTime(m.at)}{m.balanceAfter !== null && ` · solde ${money(m.balanceAfter)}`}</span>
            </span>
            <span className={cn('text-sm font-bold tabular-nums', m.direction === 'CREDIT' ? 'text-success' : 'text-ink')}>{m.direction === 'CREDIT' ? '+' : '−'} {money(m.amount)}</span>
          </li>
        ))}
      </ul>
      <MoreButton q={q} />
    </div>
  );
}

function PurchaseRow({ p }: { p: InvestPurchase }) {
  const refresh = useInvestRefresh();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cancel = async () => {
    setBusy(true);
    setError('');
    try {
      await investApi.cancelPurchase(p._id);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };
  return (
    <li className={cn(card, 'flex flex-col gap-2')}>
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-ink break-words">{parts(p.parts)} · {p.accountName ?? 'SBC Invest'}</span>
          <span className="block text-xs text-ink-3">{dateTime(p.createdAt)} · {METHOD[p.method]}</span>
        </span>
        <span className="flex flex-col items-end gap-1">
          <span className="text-sm font-bold text-ink tabular-nums">{money(p.amount)}</span>
          <Badge {...PURCHASE_STATUS[p.status]} />
        </span>
      </div>
      {p.status === 'pending' && (
        <>
          {p.reservedUntil && <p className="text-xs text-ink-2">Parts réservées jusqu’au {dateTime(p.reservedUntil)}.</p>}
          {asking ? (
            <div className="flex flex-col gap-2 bg-surface-2 rounded-tile p-3">
              <p className="text-sm text-ink-2">Annuler cet achat ? Si vous avez déjà payé, n’annulez pas : attendez la confirmation.</p>
              <div className="flex gap-2">
                <button type="button" className={softBtn} disabled={busy} onClick={() => setAsking(false)}>Garder</button>
                <button type="button" className={cn(softBtn, 'text-danger')} disabled={busy} onClick={cancel}>{busy ? 'Annulation…' : 'Oui, annuler'}</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {p.method === 'mobile_money' && p.paymentSessionId && (
                <button type="button" className={cn(softBtn, 'bg-primary text-white border-primary')} onClick={() => redirectTo(sbcApiService.generatePaymentUrl(p.paymentSessionId!))}>Continuer le paiement</button>
              )}
              {p.method === 'mobile_money' && <button type="button" className={softBtn} onClick={() => setAsking(true)}>Annuler</button>}
            </div>
          )}
        </>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}
    </li>
  );
}

function Purchases() {
  const q = useMyPurchases();
  if (q.isLoading) return <Loading label="Chargement de vos achats" />;
  if (q.isError) return <Failed error={q.error} onRetry={() => q.refetch()} />;
  const rows = q.data!.pages.flatMap((p) => p.purchases);
  if (!rows.length) return <Empty>Vous n’avez encore rien acheté.</Empty>;
  return <div className="flex flex-col gap-3"><ul className="flex flex-col gap-3">{rows.map((p) => <PurchaseRow key={p._id} p={p} />)}</ul><MoreButton q={q} /></div>;
}

/** The member's parts, Invest wallet, statements and purchases. The notifications open it. */
export default function InvestPortfolio() {
  const [params, setParams] = useSearchParams();
  const asked = params.get('onglet');
  const tab: Tab = TABS.find((t) => t.key === asked)?.key ?? 'parts';
  const summary = useInvestSummary();
  const { refreshUser } = useAuth();
  const [transferring, setTransferring] = useState(false);
  const s = summary.data;
  return (
    <InvestPage title="Mes parts" back="/invest">
      <div className="flex flex-col gap-4">
        {s ? (
          <section className="bg-primary text-white rounded-card p-5 flex flex-col gap-4" aria-label="Portefeuille Invest">
            <div>
              <p className="text-sm text-white/80">Portefeuille Invest</p>
              <p className="text-3xl font-bold tabular-nums" data-testid="invest-wallet">{money(s.wallet)}</p>
            </div>
            <button type="button" disabled={!s.open.transfers || s.wallet < s.minTransfer} onClick={() => setTransferring(true)}
              className="h-11 rounded-pill bg-white text-primary font-semibold disabled:opacity-60">
              Transférer vers mon solde SBC
            </button>
            {(!s.open.transfers || s.wallet < s.minTransfer) && (
              <p className="text-xs text-white/85">{s.open.transfers ? `À partir de ${money(s.minTransfer)}.` : 'Les transferts sont suspendus pour le moment.'}</p>
            )}
          </section>
        ) : summary.isError ? <Failed error={summary.error} onRetry={() => summary.refetch()} /> : null}

        <div role="tablist" aria-label="Mes parts" className="grid grid-cols-4 gap-1 bg-surface-2 rounded-card p-1">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => { setParams({ onglet: t.key }, { replace: true }); void summary.refetch(); }}
              className={cn('h-10 min-w-0 rounded-tile text-[13px] font-semibold', tab === t.key ? 'bg-surface text-primary border border-border' : 'text-ink-2')}>
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'parts' && <Holdings />}
        {tab === 'releves' && <Statements />}
        {tab === 'mouvements' && <Movements />}
        {tab === 'achats' && <Purchases />}
        {s?.open.resale && tab === 'parts' && <Link to="/invest/revente?onglet=vendre" className={softBtn}>Revendre des parts</Link>}
      </div>
      {s && <TransferSheet open={transferring} summary={s} onClose={() => setTransferring(false)} onDone={() => { void refreshUser(); }} />}
    </InvestPage>
  );
}
