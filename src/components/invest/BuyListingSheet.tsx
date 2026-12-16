import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sheet } from '../relance/ui/Sheet';
import { codeLooksComplete } from '../security/AuthenticatorCodeField';
import { investApi, InvestError } from '../../services/investApi';
import { useBlockRemoteControl } from '../../services/remoteAssist';
import { useActionKey, useInvestAccount, useInvestRefresh, useInvestSummary } from '../../hooks/useInvest';
import { cn } from '../../lib/utils';
import type { InvestListing, InvestTrade } from '../../types/invest';
import CodeStep from './CodeStep';
import { money, parts as partsLabel } from './format';
import { ErrorNote, PartsPicker, primaryBtn } from './ui';

/** Buying parts another member resells, from the Invest wallet. */
export default function BuyListingSheet({ listing, onClose }: { listing: InvestListing | null; onClose: () => void }) {
  useBlockRemoteControl(!!listing);
  const refresh = useInvestRefresh();
  const { keyFor, settle } = useActionKey();
  const summary = useInvestSummary(!!listing);
  const page = useInvestAccount(listing?.accountId);
  const [count, setCount] = useState(1);
  const [accepted, setAccepted] = useState(false);
  const [code, setCode] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<InvestTrade | null>(null);
  const listingId = listing?._id;
  useEffect(() => { setCount(1); setAccepted(false); setCode(''); setNeedsSetup(false); setError(''); setDone(null); }, [listingId]);
  if (!listing) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;

  const version = page.data?.account.infoSheet?.version ?? 0;
  const canBuy = page.data?.mine.canStillBuy ?? 0;
  const max = Math.max(1, Math.min(listing.available, canBuy));
  const amount = count * listing.pricePerPart;
  const missing = summary.data ? amount - summary.data.wallet : 0;

  const buy = async () => {
    setBusy(true);
    setError('');
    try {
      const t = await investApi.buyListing(listing._id, {
        parts: count, pricePerPart: listing.pricePerPart, infoSheetVersion: version, authCode: code.trim(), idempotencyKey: keyFor(`market:${listing._id}:${count}:${version}`),
      });
      settle();
      setDone(t);
      void refresh();
    } catch (err) {
      settle(err);
      const e = err as InvestError;
      if (e.code === 'AUTHENTICATOR_REQUIRED') { setNeedsSetup(true); return; }
      if (e.code === 'AUTH_CODE_INVALID') setCode('');
      if (e.code === 'INFO_SHEET_CHANGED') setAccepted(false);
      if (e.status === 409) void refresh();
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={() => !busy && onClose()} title={done ? 'Votre achat' : `Parts de ${listing.accountName ?? 'ce compte'}`}
      footer={done
        ? <button type="button" onClick={onClose} className={cn(primaryBtn, 'w-full')}>Fermer</button>
        : <button type="button" onClick={buy} disabled={busy || !accepted || !version || canBuy < 1 || missing > 0 || needsSetup || !codeLooksComplete(code)} className={cn(primaryBtn, 'w-full')}>{busy ? 'Achat…' : `Payer ${money(amount)}`}</button>}>
      {done ? (
        <div role="status" className="flex flex-col gap-2 py-3 text-center">
          <p className="font-bold text-ink">{done.status === 'completed' ? `${partsLabel(done.parts)} à vous` : done.status === 'pending' ? 'Achat en cours' : 'L’achat n’a pas abouti'}</p>
          <p className="text-sm text-ink-2">{done.status === 'completed' ? 'Elles comptent dès maintenant pour les prochaines commissions.' : done.status === 'pending' ? 'Il se termine tout seul en quelques minutes. Suivez-le dans « Mes ventes et achats ».' : 'Votre portefeuille n’a pas été débité, ou il a été recrédité.'}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink-2">{money(listing.pricePerPart)} par part ({money(listing.unitPrice ?? 0)} au départ chez SBC). Payé depuis votre portefeuille Invest.</p>
          {page.data && canBuy < 1 ? <ErrorNote>Vous avez déjà le maximum de parts de ce compte.</ErrorNote>
            : <PartsPicker id="invest-market-parts" value={Math.min(count, max)} max={max} onChange={setCount} disabled={busy} />}
          {summary.data && <p className="text-sm text-ink-2">Portefeuille Invest : <strong className="text-ink">{money(summary.data.wallet)}</strong></p>}
          {missing > 0 && <ErrorNote>Il vous manque {money(missing)} dans votre portefeuille Invest.</ErrorNote>}
          <p className="text-sm text-ink-2">Vos parts rapportent à partir de votre achat. Les commissions arrivées avant restent aux membres qui avaient déjà des parts.</p>
          <label className="flex items-start gap-3 text-sm text-ink-2">
            <input type="checkbox" checked={accepted} disabled={busy || !version} onChange={(e) => setAccepted(e.target.checked)} className="accent-primary size-5 mt-0.5 shrink-0" />
            <span>J’ai lu et j’accepte la <Link to={`/invest/comptes/${listing.accountId}`} className="font-semibold text-primary">fiche d’information</Link> de ce compte. Je sais que les revenus ne sont pas garantis.</span>
          </label>
          <CodeStep id="invest-market-code" code={code} onCode={(v) => { setCode(v); setError(''); }} needsSetup={needsSetup} onReady={() => setNeedsSetup(false)} action="acheter des parts" />
          {error && <ErrorNote>{error}</ErrorNote>}
        </div>
      )}
    </Sheet>
  );
}
