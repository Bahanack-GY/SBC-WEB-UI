import { useEffect, useState } from 'react';
import { Sheet } from '../relance/ui/Sheet';
import { codeLooksComplete } from '../security/AuthenticatorCodeField';
import { investApi, InvestError } from '../../services/investApi';
import { useBlockRemoteControl } from '../../services/remoteAssist';
import { useActionKey, useInvestRefresh } from '../../hooks/useInvest';
import { cn } from '../../lib/utils';
import type { InvestSellable } from '../../types/invest';
import CodeStep from './CodeStep';
import { money, parts as partsLabel } from './format';
import { ErrorNote, Line, PartsPicker, primaryBtn } from './ui';

/** Putting parts up for sale to other members. */
export default function SellSheet({ item, feePct, onClose }: { item: InvestSellable | null; feePct: number; onClose: () => void }) {
  useBlockRemoteControl(!!item);
  const refresh = useInvestRefresh();
  const { keyFor, settle } = useActionKey();
  const [count, setCount] = useState(1);
  const [raw, setRaw] = useState('');
  const [code, setCode] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const accountId = item?.accountId;
  const firstPrice = item?.unitPrice;
  useEffect(() => {
    setCount(1); setRaw(firstPrice ? String(firstPrice) : ''); setCode(''); setNeedsSetup(false); setError('');
  }, [accountId, firstPrice]);
  if (!item) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;

  const price = Number(raw) || 0;
  const badPrice = !!raw && (price < item.price.min || price > item.price.max);
  const gross = count * price;
  const fee = Math.floor((gross * feePct) / 100);

  const sell = async () => {
    setBusy(true);
    setError('');
    try {
      await investApi.sell({ accountId: item.accountId, parts: count, pricePerPart: price, authCode: code.trim(), idempotencyKey: keyFor(`sell:${item.accountId}:${count}:${price}`) });
      settle();
      void refresh();
      onClose();
    } catch (err) {
      settle(err);
      const e = err as InvestError;
      if (e.code === 'AUTHENTICATOR_REQUIRED') { setNeedsSetup(true); return; }
      if (e.code === 'AUTH_CODE_INVALID') setCode('');
      if (e.code === 'NOT_SELLABLE') void refresh();
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={() => !busy && onClose()} title={`Revendre des parts de ${item.accountName ?? 'ce compte'}`}
      footer={<button type="button" onClick={sell} disabled={busy || !price || badPrice || needsSetup || !codeLooksComplete(code)} className={cn(primaryBtn, 'w-full')}>{busy ? 'Mise en vente…' : `Mettre ${partsLabel(count)} en vente`}</button>}>
      <div className="flex flex-col gap-4">
        <PartsPicker id="invest-sell-parts" value={count} max={item.sellable} onChange={setCount} disabled={busy} />
        <div>
          <label htmlFor="invest-sell-price" className="text-sm font-semibold text-ink">Prix par part (F)</label>
          <input id="invest-sell-price" inputMode="numeric" value={raw} disabled={busy} onChange={(e) => { setRaw(e.target.value.replace(/\D/g, '').slice(0, 9)); setError(''); }}
            className="mt-2 w-full h-12 px-4 text-lg font-bold text-ink border border-border rounded-tile bg-surface tabular-nums" />
          <p className={cn('mt-1 text-xs', badPrice ? 'text-danger' : 'text-ink-3')}>Entre {money(item.price.min)} et {money(item.price.max)}. Prix de départ chez SBC : {money(item.unitPrice ?? 0)}.</p>
        </div>
        {!!price && !badPrice && (
          <dl className="bg-surface-2 rounded-tile px-3 py-2">
            <Line label="Prix de vente" value={money(gross)} />
            <Line label={`Frais SBC (${feePct} %)`} value={`− ${money(fee)}`} />
            <Line label="Vous recevez" value={money(gross - fee)} strong />
          </dl>
        )}
        <p className="text-sm text-ink-2">L’argent arrive dans votre portefeuille Invest quand un membre achète. Les commissions reçues avant la vente restent à vous. Vous pouvez retirer l’offre tant qu’elle n’est pas vendue.</p>
        <CodeStep id="invest-sell-code" code={code} onCode={(v) => { setCode(v); setError(''); }} needsSetup={needsSetup} onReady={() => setNeedsSetup(false)} action="revendre vos parts" />
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
    </Sheet>
  );
}
