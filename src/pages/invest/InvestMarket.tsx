import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import BuyListingSheet from '../../components/invest/BuyListingSheet';
import SellSheet from '../../components/invest/SellSheet';
import { day, money, parts } from '../../components/invest/format';
import { Badge, card, Empty, ErrorNote, Failed, InvestPage, Loading, MoreButton, softBtn } from '../../components/invest/ui';
import { useInvestRefresh, useMarket, useMyListings, useMyTrades } from '../../hooks/useInvest';
import { investApi } from '../../services/investApi';
import { cn } from '../../lib/utils';
import type { InvestListing, InvestSellable } from '../../types/invest';

const LISTING_STATUS: Record<string, { label: string; tone: string }> = {
  open: { label: 'En ligne', tone: 'bg-success-soft text-success' },
  sold: { label: 'Vendue', tone: 'bg-primary-soft text-primary' },
  cancelled: { label: 'Retirée', tone: 'bg-surface-2 text-ink-2' },
};
const OVER = { label: 'Terminée', tone: 'bg-surface-2 text-ink-2' };
const TRADE_STATUS = {
  pending: { label: 'En cours', tone: 'bg-accent-soft text-ink' },
  completed: { label: 'Terminé', tone: 'bg-success-soft text-success' },
  failed: { label: 'Non abouti', tone: 'bg-danger-soft text-danger' },
};

function Buy() {
  const q = useMarket('');
  const [chosen, setChosen] = useState<InvestListing | null>(null);
  if (q.isLoading) return <Loading label="Chargement des offres" />;
  if (q.isError) return <Failed error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data!.pages[0].open) return <Empty>La revente entre membres n’est pas ouverte pour le moment.</Empty>;
  const rows = q.data!.pages.flatMap((p) => p.listings);
  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 && <Empty>Aucun membre ne revend de parts pour le moment.</Empty>}
      <ul className="flex flex-col gap-3">
        {rows.map((l) => (
          <li key={l._id} className={cn(card, 'flex items-center justify-between gap-3')}>
            <span className="min-w-0">
              <span className="block font-bold text-ink break-words">{l.accountName}</span>
              <span className="block text-sm text-ink-2">{parts(l.available)} à {money(l.pricePerPart)} la part</span>
              {l.unitPrice !== null && <span className="block text-xs text-ink-3">Prix de départ : {money(l.unitPrice)}</span>}
            </span>
            {l.mine ? <Badge label="Mon offre" tone="bg-surface-2 text-ink-2" />
              : <button type="button" onClick={() => setChosen(l)} className={cn(softBtn, 'bg-primary text-white border-primary')}>Acheter</button>}
          </li>
        ))}
      </ul>
      <MoreButton q={q} />
      <BuyListingSheet listing={chosen} onClose={() => setChosen(null)} />
    </div>
  );
}

function MyListing({ l }: { l: InvestListing }) {
  const refresh = useInvestRefresh();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cancel = async () => {
    setBusy(true);
    setError('');
    try { await investApi.cancelListing(l._id); await refresh(); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  return (
    <li className={cn(card, 'flex flex-col gap-2')}>
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-ink break-words">{parts(l.parts)} · {l.accountName}</span>
          <span className="block text-xs text-ink-3">{money(l.pricePerPart)} la part · {day(l.createdAt)}{l.status === 'open' && l.available < l.parts ? ` · reste ${parts(l.available)}` : ''}</span>
          {l.closedReason && <span className="block text-xs text-ink-3">{l.closedReason}</span>}
        </span>
        <Badge {...(LISTING_STATUS[l.status] ?? OVER)} />
      </div>
      {l.status === 'open' && <button type="button" disabled={busy} onClick={cancel} className={cn(softBtn, 'self-start')}>{busy ? 'Retrait…' : 'Retirer l’offre'}</button>}
      {error && <ErrorNote>{error}</ErrorNote>}
    </li>
  );
}

function Sell() {
  const q = useMyListings();
  const trades = useMyTrades();
  const [chosen, setChosen] = useState<InvestSellable | null>(null);
  if (q.isLoading) return <Loading label="Chargement de vos offres" />;
  if (q.isError) return <Failed error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data!;
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3" aria-labelledby="sell-mine">
        <h2 id="sell-mine" className="font-bold text-ink">Mes parts à revendre</h2>
        {!d.open && <p className="text-sm text-ink-2 bg-surface-2 rounded-card px-4 py-3">La revente n’est pas ouverte pour le moment.</p>}
        {d.sellable.length === 0 && <Empty>Vous n’avez pas de part à revendre.</Empty>}
        {d.sellable.map((s) => (
          <div key={s.accountId} className={cn(card, 'flex items-center justify-between gap-3')}>
            <span className="min-w-0">
              <span className="block font-semibold text-ink break-words">{s.accountName}</span>
              <span className="block text-xs text-ink-2">
                {parts(s.parts)}{s.listed > 0 && `, dont ${s.listed} en vente`}
                {s.sellable < 1 && s.nextAt && ` · à revendre dès le ${day(s.nextAt)}`}
              </span>
            </span>
            <button type="button" disabled={!d.open || s.sellable < 1} onClick={() => setChosen(s)} className={softBtn}>Revendre</button>
          </div>
        ))}
        <p className="text-xs text-ink-3">{d.holdDays > 0 ? `Une part se revend ${d.holdDays} jours après son achat. ` : ''}Frais SBC : {d.feePct} % du prix, payés par le vendeur.</p>
      </section>
      {d.listings.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="sell-listings">
          <h2 id="sell-listings" className="font-bold text-ink">Mes offres</h2>
          <ul className="flex flex-col gap-3">{d.listings.map((l) => <MyListing key={l._id} l={l} />)}</ul>
        </section>
      )}
      {!!trades.data?.length && (
        <section className="flex flex-col gap-3" aria-labelledby="sell-trades">
          <h2 id="sell-trades" className="font-bold text-ink">Mes ventes et achats</h2>
          <ul className={cn(card, 'divide-y divide-border py-1')}>
            {trades.data.map((t) => (
              <li key={t._id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink break-words">{t.side === 'buy' ? 'Achat' : 'Vente'} · {parts(t.parts)} · {t.accountName}</span>
                  <span className="block text-xs text-ink-3">{day(t.createdAt)}{t.side === 'sell' && t.fee > 0 ? ` · frais ${money(t.fee)}` : ''}</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="text-sm font-bold text-ink tabular-nums">{t.side === 'buy' ? '−' : '+'} {money(t.amount)}</span>
                  <Badge {...TRADE_STATUS[t.status]} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <SellSheet item={chosen} feePct={d.feePct} onClose={() => setChosen(null)} />
    </div>
  );
}

/** Parts members resell to each other. Neither sees who the other is. */
export default function InvestMarket() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('onglet') === 'vendre' ? 'vendre' : 'acheter';
  return (
    <InvestPage title="Revente de parts" back="/invest">
      <div role="tablist" aria-label="Revente" className="grid grid-cols-2 gap-1 bg-surface-2 rounded-card p-1 mb-4">
        {([['acheter', 'Acheter'], ['vendre', 'Vendre']] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setParams({ onglet: key }, { replace: true })}
            className={cn('h-10 rounded-tile text-sm font-semibold', tab === key ? 'bg-surface text-primary border border-border' : 'text-ink-2')}>{label}</button>
        ))}
      </div>
      {tab === 'acheter' ? <Buy /> : <Sell />}
    </InvestPage>
  );
}
