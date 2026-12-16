import { useEffect, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { CheckmarkCircle02Icon, Clock01Icon } from '@hugeicons/core-free-icons';
import { Sheet } from '../relance/ui/Sheet';
import { codeLooksComplete } from '../security/AuthenticatorCodeField';
import { investApi, InvestError } from '../../services/investApi';
import { sbcApiService } from '../../services/SBCApiService';
import { useBlockRemoteControl } from '../../services/remoteAssist';
import { redirectTo } from '../../utils/redirect';
import { useActionKey, useInvestRefresh } from '../../hooks/useInvest';
import { cn } from '../../lib/utils';
import type { InvestAccountPage, InvestPayMethod, InvestPurchase, InvestSummary } from '../../types/invest';
import CodeStep from './CodeStep';
import { money, parts as partsLabel } from './format';
import { ErrorNote, PartsPicker, primaryBtn } from './ui';

const CHECK_EVERY_MS = 4000;
const CHECKS = 8;

/** Buying parts from SBC: how many, the information sheet accepted, how it is paid. */
export default function BuyPartsSheet({ open, page, summary, onClose, onReadSheet }: {
  open: boolean;
  page: InvestAccountPage;
  summary?: InvestSummary;
  onClose: () => void;
  onReadSheet: () => void;
}) {
  // Money leaves the account here: no remote control while the sheet is open.
  useBlockRemoteControl(open);
  const refresh = useInvestRefresh();
  const { keyFor, settle } = useActionKey();
  const { account } = page;
  const max = Math.max(1, Math.min(account.maxPartsPerPurchase, page.mine.canStillBuy, account.availableParts));
  const [count, setCount] = useState(1);
  const [method, setMethod] = useState<InvestPayMethod>('mobile_money');
  const [accepted, setAccepted] = useState(false);
  const [code, setCode] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<InvestPurchase | null>(null);

  useEffect(() => {
    if (!open) return;
    setCount(1); setMethod('mobile_money'); setCode(''); setNeedsSetup(false); setError(''); setDone(null);
  }, [open]);
  // Another version of the sheet must be accepted again.
  const version = account.infoSheet?.version ?? 0;
  useEffect(() => setAccepted(false), [open, version]);

  const pendingId = done?.status === 'pending' ? done._id : null;
  useEffect(() => {
    if (!open || !pendingId) return;
    let tries = 0, stopped = false;
    const t = setInterval(async () => {
      tries++;
      try {
        const p = await investApi.purchase(pendingId);
        if (!stopped && p.status !== 'pending') { setDone(p); void refresh(); }
      } catch { /* asked again at the next turn */ }
      if (tries >= CHECKS) clearInterval(t);
    }, CHECK_EVERY_MS);
    return () => { stopped = true; clearInterval(t); };
  }, [open, pendingId, refresh]);

  const amount = count * account.unitPrice;
  const available = method === 'balance' ? summary?.mainBalance : method === 'invest_wallet' ? summary?.wallet : undefined;
  const short = available !== undefined && available < amount;
  const withCode = method !== 'mobile_money';

  const pay = async () => {
    setBusy(true);
    setError('');
    const what = `${account._id}:${count}:${method}:${version}`;
    try {
      const { purchase, sessionId } = await investApi.buy(account._id, {
        parts: count, method, infoSheetVersion: version, idempotencyKey: keyFor(what), ...(withCode ? { authCode: code.trim() } : {}),
      });
      settle();
      void refresh();
      if (method === 'mobile_money' && purchase.status === 'pending') {
        if (!sessionId) { setError('Le paiement n’a pas pu être ouvert. Réessayez.'); return; }
        redirectTo(sbcApiService.generatePaymentUrl(sessionId));
        return;
      }
      setDone(purchase);
    } catch (err) {
      settle(err);
      const e = err as InvestError;
      if (e.code === 'AUTHENTICATOR_REQUIRED') { setNeedsSetup(true); return; }
      if (e.code === 'AUTH_CODE_INVALID') setCode('');
      if (e.code === 'INFO_SHEET_CHANGED') { setAccepted(false); void refresh(); }
      if (e.code === 'PURCHASE_PENDING' || e.code === 'NOT_ENOUGH_PARTS' || e.code === 'MEMBER_CAP_REACHED') void refresh();
      setError(e.code === 'PURCHASE_PENDING' ? `${e.message} Retrouvez-le dans « Mes parts », onglet « Achats » : vous pouvez le payer ou l’annuler.` : e.message);
    } finally {
      setBusy(false);
    }
  };

  const blocked = busy || !accepted || short || needsSetup || !version || (withCode && !codeLooksComplete(code));
  const choices: { key: InvestPayMethod; label: string; note: string }[] = [
    { key: 'mobile_money', label: 'Mobile Money', note: 'Vous continuez sur la page de paiement.' },
    { key: 'balance', label: 'Mon solde SBC', note: summary ? `Solde : ${money(summary.mainBalance)}` : 'Payé tout de suite.' },
    { key: 'invest_wallet', label: 'Mon portefeuille Invest', note: summary ? `Solde : ${money(summary.wallet)}` : 'Payé tout de suite.' },
  ];

  return (
    <Sheet open={open} onClose={() => !busy && onClose()} title={done ? 'Votre achat' : `Acheter des parts de ${account.name}`}
      footer={done
        ? <button type="button" onClick={onClose} className={cn(primaryBtn, 'w-full')}>Fermer</button>
        : <button type="button" onClick={pay} disabled={blocked} className={cn(primaryBtn, 'w-full')}>{busy ? 'Un instant…' : `Payer ${money(amount)}`}</button>}>
      {done ? (
        <div className="flex flex-col items-center text-center gap-3 py-4" role="status">
          <span className={cn('size-14 grid place-items-center rounded-pill', done.status === 'paid' ? 'bg-success-soft text-success' : 'bg-accent-soft text-accent')}>
            <HugeiconsIcon icon={done.status === 'paid' ? CheckmarkCircle02Icon : Clock01Icon} size={30} />
          </span>
          <p className="font-bold text-ink">
            {done.status === 'paid' ? `${partsLabel(done.parts)} de ${account.name} à vous` : done.status === 'pending' ? 'Paiement en cours de vérification' : 'L’achat n’a pas abouti'}
          </p>
          <p className="text-sm text-ink-2">
            {done.status === 'paid' ? 'Vos parts comptent à partir de maintenant pour les prochaines commissions de ce compte.'
              : done.status === 'pending' ? 'Vos parts sont réservées. Elles seront à vous dès la confirmation ; sinon, rien n’est débité ou l’argent vous est rendu.'
                : done.status === 'refunded' ? 'L’argent a été rendu sur votre solde SBC.' : 'Aucune part n’a été achetée.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <PartsPicker id="invest-buy-parts" value={Math.min(count, max)} max={max} onChange={setCount} disabled={busy} />
          <fieldset>
            <legend className="text-sm font-semibold text-ink mb-2">Paiement</legend>
            <div className="flex flex-col gap-2">
              {choices.map((c) => (
                <label key={c.key} className={cn('flex items-start gap-3 rounded-tile border px-3 py-3 cursor-pointer', method === c.key ? 'border-primary bg-primary-soft' : 'border-border bg-surface')}>
                  <input type="radio" name="invest-method" checked={method === c.key} disabled={busy} onChange={() => { setMethod(c.key); setError(''); setNeedsSetup(false); }} className="accent-primary size-4 mt-0.5" />
                  <span className="flex-1">
                    <span className="block text-sm font-semibold text-ink">{c.label}</span>
                    <span className="block text-xs text-ink-2">{c.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {short && <ErrorNote>Il vous manque {money(amount - available!)} : prenez moins de parts ou payez autrement.</ErrorNote>}
          <p className="text-sm text-ink-2">Vos parts rapportent à partir de votre achat. Les commissions arrivées avant restent aux membres qui avaient déjà des parts.</p>
          <label className="flex items-start gap-3 text-sm text-ink-2">
            <input type="checkbox" checked={accepted} disabled={busy || !version} onChange={(e) => setAccepted(e.target.checked)} className="accent-primary size-5 mt-0.5 shrink-0" />
            <span>J’ai lu et j’accepte la fiche d’information. Je sais que les revenus ne sont pas garantis et que je peux recevoir moins que ce que je paie.</span>
          </label>
          <button type="button" onClick={onReadSheet} className="self-start text-sm font-semibold text-primary">Lire la fiche d’information</button>
          {withCode && !short && (
            <CodeStep id="invest-buy-code" code={code} onCode={(v) => { setCode(v); setError(''); }} needsSetup={needsSetup} onReady={() => setNeedsSetup(false)} action="payer avec votre solde" />
          )}
          {error && <ErrorNote>{error}</ErrorNote>}
        </div>
      )}
    </Sheet>
  );
}
