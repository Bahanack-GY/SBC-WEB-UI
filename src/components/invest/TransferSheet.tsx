import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sheet } from '../relance/ui/Sheet';
import { investApi } from '../../services/investApi';
import { useBlockRemoteControl } from '../../services/remoteAssist';
import { useActionKey, useInvestRefresh } from '../../hooks/useInvest';
import { cn } from '../../lib/utils';
import type { InvestSummary } from '../../types/invest';
import { money } from './format';
import { ErrorNote, primaryBtn } from './ui';

/** Invest wallet → SBC balance, from where the member withdraws as usual. */
export default function TransferSheet({ open, summary, onClose, onDone }: { open: boolean; summary: InvestSummary; onClose: () => void; onDone?: () => void }) {
  useBlockRemoteControl(open);
  const refresh = useInvestRefresh();
  const { keyFor, settle } = useActionKey();
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ amount: number; mainBalance: number } | null>(null);
  useEffect(() => { if (open) { setRaw(''); setError(''); setDone(null); } }, [open]);

  const amount = Number(raw) || 0;
  const problem = !raw ? '' : amount < summary.minTransfer ? `Montant minimum : ${money(summary.minTransfer)}.` : amount > summary.wallet && !busy ? `Votre portefeuille contient ${money(summary.wallet)}.` : '';

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await investApi.transfer({ amount, idempotencyKey: keyFor(`transfer:${amount}`) });
      settle();
      setDone(r);
      void refresh();
      onDone?.();
    } catch (err) {
      settle(err);
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={() => !busy && onClose()} title="Transférer vers mon solde SBC"
      footer={done
        ? <button type="button" onClick={onClose} className={cn(primaryBtn, 'w-full')}>Fermer</button>
        : <button type="button" onClick={send} disabled={busy || !amount || !!problem} className={cn(primaryBtn, 'w-full')}>{busy ? 'Transfert…' : amount && !problem ? `Transférer ${money(amount)}` : 'Transférer'}</button>}>
      {done ? (
        <div role="status" className="flex flex-col gap-2 py-3 text-center">
          <p className="font-bold text-ink">{money(done.amount)} transférés</p>
          <p className="text-sm text-ink-2">Votre solde SBC est maintenant de {money(done.mainBalance)}.</p>
          <Link to="/wallet" className="text-sm font-semibold text-primary py-1">Aller à mon portefeuille SBC pour retirer</Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink-2">Disponible : <strong className="text-ink">{money(summary.wallet)}</strong>. Le transfert est immédiat et gratuit.</p>
          <label htmlFor="invest-transfer" className="text-sm font-semibold text-ink">Montant (F)</label>
          <div className="flex gap-2">
            <input id="invest-transfer" inputMode="numeric" value={raw} disabled={busy} onChange={(e) => { setRaw(e.target.value.replace(/\D/g, '').slice(0, 10)); setError(''); }}
              className="flex-1 min-w-0 h-12 px-4 text-lg font-bold text-ink border border-border rounded-tile bg-surface tabular-nums" placeholder="0" />
            <button type="button" disabled={busy} onClick={() => setRaw(String(summary.wallet))} className="h-12 px-4 rounded-tile border border-border bg-surface text-sm font-semibold text-primary">Tout</button>
          </div>
          {(error || problem) && <ErrorNote>{error || problem}</ErrorNote>}
        </div>
      )}
    </Sheet>
  );
}
